import logging
from contextlib import asynccontextmanager
from datetime import date
from uuid import UUID

from fastapi import Cookie, Depends, FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import ValidationError

from . import metrics, store
from .auth import (
    COOKIE_NAME,
    authenticate,
    create_session_token,
    get_current_user,
    login_limiter,
    public_user,
    require_roles,
    user_from_token,
)
from .config import SETTINGS
from .copilot import run_copilot
from .database import database_engine
from .models import (
    ApprovalExecuteRequest,
    ApprovalExecuteResponse,
    ApprovalRejectRequest,
    ApprovalRejectResponse,
    AuditLog,
    BusinessTask,
    CopilotRequest,
    CopilotResponse,
    Customer,
    CustomerCreate,
    CustomerStatus,
    DashboardMetrics,
    FollowUpTaskPayload,
    HealthResponse,
    LoginRequest,
    NotificationItem,
    OperationsReport,
    SessionUser,
    TaskCreate,
    TaskStatus,
)

APP_VERSION = "1.0.0"
SUPPORTED_APPROVAL_ACTIONS = {"create_follow_up_task"}

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_: FastAPI):
    store.init_db()
    yield


app = FastAPI(title="AI Business Copilot API", version=APP_VERSION, lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(SETTINGS.frontend_origins),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["Content-Type"],
)

require_writer = require_roles("admin", "manager", "sales")
require_approver = require_roles("admin", "manager")


@app.get("/api/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(status="ok", service="AI Business Copilot", version=APP_VERSION, database=database_engine())


@app.post("/api/auth/login", response_model=SessionUser)
def login(payload: LoginRequest, response: Response) -> dict:
    # Keyed by account, not IP: behind the frontend proxy every request shares one IP,
    # and a forged X-Forwarded-For must not open a fresh budget of guesses.
    limiter_key = payload.email.strip().lower()
    retry_after = login_limiter.retry_after(limiter_key)
    if retry_after:
        raise HTTPException(
            status_code=429,
            detail="Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau.",
            headers={"Retry-After": str(retry_after)},
        )

    user = authenticate(payload.email, payload.password)
    if not user:
        login_limiter.register_failure(limiter_key)
        raise HTTPException(status_code=401, detail="Email hoặc mật khẩu không đúng")

    login_limiter.reset(limiter_key)
    response.set_cookie(
        key=COOKIE_NAME,
        value=create_session_token(user),
        httponly=True,
        secure=SETTINGS.session_cookie_secure,
        samesite="lax",
        max_age=SETTINGS.session_hours * 60 * 60,
        path="/",
    )
    store.add_audit(user["email"], "auth.login", "user", user["id"], {"role": user["role"]})
    return public_user(user)


@app.get("/api/auth/me", response_model=SessionUser)
def me(user: dict = Depends(get_current_user)) -> dict:
    return public_user(user)


@app.post("/api/auth/logout", status_code=204)
def logout(response: Response, orbit_session: str | None = Cookie(default=None)) -> None:
    # Clearing the cookie must work even when the session already expired.
    user = user_from_token(orbit_session)
    if user:
        store.add_audit(user["email"], "auth.logout", "user", user["id"], {})
    response.delete_cookie(COOKIE_NAME, path="/", httponly=True, secure=SETTINGS.session_cookie_secure, samesite="lax")


@app.get("/api/dashboard", response_model=DashboardMetrics)
def dashboard(user: dict = Depends(get_current_user)) -> DashboardMetrics:
    return metrics.dashboard_metrics(store.list_customers(), store.list_tasks())


@app.get("/api/customers", response_model=list[Customer])
def list_customers(status: CustomerStatus | None = None, user: dict = Depends(get_current_user)) -> list[Customer]:
    return store.list_customers(status)


@app.post("/api/customers", response_model=Customer, status_code=201)
def create_customer(payload: CustomerCreate, actor: dict = Depends(require_writer)) -> Customer:
    return store.add_customer(payload, actor["email"])


@app.get("/api/tasks", response_model=list[BusinessTask])
def list_tasks(user: dict = Depends(get_current_user)) -> list[BusinessTask]:
    return store.list_tasks()


@app.post("/api/tasks", response_model=BusinessTask, status_code=201)
def create_task(payload: TaskCreate, actor: dict = Depends(require_writer)) -> BusinessTask:
    if payload.customer_id and not store.get_customer(payload.customer_id):
        raise HTTPException(status_code=404, detail="Customer not found")
    return store.add_task(payload, actor["email"])


@app.patch("/api/tasks/{task_id}/status", response_model=BusinessTask)
def patch_task_status(task_id: UUID, status: TaskStatus, actor: dict = Depends(require_writer)) -> BusinessTask:
    task = store.update_task_status(task_id, status, actor["email"])
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return task


@app.post("/api/copilot", response_model=CopilotResponse)
def copilot(payload: CopilotRequest, user: dict = Depends(get_current_user)) -> CopilotResponse:
    return run_copilot(payload.message)


def _validate_follow_up(request_action: str, payload: dict) -> FollowUpTaskPayload:
    if request_action not in SUPPORTED_APPROVAL_ACTIONS:
        raise HTTPException(status_code=400, detail="Unsupported approval action")
    try:
        return FollowUpTaskPayload.model_validate(payload)
    except ValidationError as exc:
        fields = sorted({".".join(str(part) for part in error["loc"]) for error in exc.errors()})
        raise HTTPException(status_code=422, detail=f"Invalid fields: {', '.join(fields)}") from exc


@app.post("/api/approvals/execute", response_model=ApprovalExecuteResponse, status_code=201)
def execute_approval(request: ApprovalExecuteRequest, actor: dict = Depends(require_approver)) -> ApprovalExecuteResponse:
    follow_up = _validate_follow_up(request.action, request.payload)
    if not store.get_customer(follow_up.customer_id):
        raise HTTPException(status_code=404, detail="Customer not found")
    if follow_up.due_date < date.today():
        raise HTTPException(status_code=422, detail="Due date cannot be in the past")

    task = store.create_approved_task(
        request.action,
        follow_up.model_dump(mode="json"),
        TaskCreate(
            title=follow_up.title,
            description=follow_up.description,
            assignee=follow_up.assignee,
            due_date=follow_up.due_date,
            customer_id=follow_up.customer_id,
            priority=follow_up.priority,
        ),
        actor["email"],
    )
    return ApprovalExecuteResponse(status="approved", message="Công việc đã được tạo thành công.", task=task)


@app.post("/api/approvals/reject", response_model=ApprovalRejectResponse)
def reject_approval(request: ApprovalRejectRequest, actor: dict = Depends(require_approver)) -> ApprovalRejectResponse:
    if request.action not in SUPPORTED_APPROVAL_ACTIONS:
        raise HTTPException(status_code=400, detail="Unsupported approval action")
    store.record_approval(request.action, {**request.payload, "reason": request.reason}, "rejected", actor["email"])
    return ApprovalRejectResponse(status="rejected", message="Đề xuất đã bị từ chối. Không có dữ liệu nào được thay đổi.")


@app.get("/api/audit-logs", response_model=list[AuditLog])
def audit_logs(actor: dict = Depends(require_approver)) -> list[dict]:
    return store.list_audits()


@app.get("/api/notifications", response_model=list[NotificationItem])
def notifications(actor: dict = Depends(get_current_user)) -> list[dict]:
    return store.list_notifications()


@app.get("/api/reports/operations", response_model=OperationsReport)
def operations_report(actor: dict = Depends(get_current_user)) -> OperationsReport:
    return metrics.operations_report(store.list_customers(), store.list_tasks())
