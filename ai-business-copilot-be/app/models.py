from datetime import date, datetime
from enum import StrEnum
from typing import Annotated
from uuid import UUID, uuid4

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from . import clock

ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
LongText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]
Email = Annotated[
    str,
    StringConstraints(strip_whitespace=True, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$"),
]


class CustomerStatus(StrEnum):
    active = "active"
    at_risk = "at_risk"
    lead = "lead"


class TaskStatus(StrEnum):
    todo = "todo"
    in_progress = "in_progress"
    done = "done"


class TaskPriority(StrEnum):
    low = "low"
    medium = "medium"
    high = "high"
    urgent = "urgent"


class Customer(BaseModel):
    id: UUID = Field(default_factory=uuid4)
    name: str
    company: str
    email: str
    phone: str = ""
    status: CustomerStatus = CustomerStatus.lead
    value: int = 0
    last_contact: date
    owner: str


class CustomerCreate(BaseModel):
    name: ShortText
    company: ShortText
    email: Email
    phone: Annotated[str, StringConstraints(strip_whitespace=True, max_length=32)] = ""
    status: CustomerStatus = CustomerStatus.lead
    value: int = Field(default=0, ge=0, le=10**15)
    last_contact: date = Field(default_factory=clock.today)
    owner: ShortText = "Chưa phân công"


class BusinessTask(BaseModel):
    id: UUID = Field(default_factory=uuid4)
    title: str
    description: str = ""
    status: TaskStatus = TaskStatus.todo
    # Kept as plain text so rows written before priorities were validated still load.
    priority: str = TaskPriority.medium.value
    due_date: date
    assignee: str
    customer_id: UUID | None = None


class TaskCreate(BaseModel):
    title: ShortText
    description: LongText = ""
    status: TaskStatus = TaskStatus.todo
    priority: TaskPriority = TaskPriority.medium
    due_date: date
    assignee: ShortText
    customer_id: UUID | None = None


class DashboardMetrics(BaseModel):
    revenue: int
    active_customers: int
    at_risk_customers: int
    open_tasks: int
    overdue_tasks: int
    pipeline_value: int


class OwnerPerformance(BaseModel):
    owner: str
    portfolio_value: int
    customers: int


class OperationsReport(BaseModel):
    customer_distribution: dict[str, int]
    task_distribution: dict[str, int]
    owner_performance: list[OwnerPerformance]


class CopilotRequest(BaseModel):
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class ToolTrace(BaseModel):
    tool: str
    arguments: dict
    result: str


class ApprovalProposal(BaseModel):
    # Server-side id of the stored proposal; approve/reject refer to it.
    id: str
    action: str
    payload: dict
    reason: str


class Visualization(BaseModel):
    type: str
    title: str
    description: str | None = None
    unit: str | None = None
    data: list[dict]


class CopilotResponse(BaseModel):
    answer: str
    traces: list[ToolTrace] = Field(default_factory=list)
    approval: ApprovalProposal | None = None
    visualizations: list[Visualization] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=clock.utc_now)


class FollowUpTaskPayload(BaseModel):
    """Payload of a ``create_follow_up_task`` proposal, re-validated on approval."""

    model_config = ConfigDict(extra="ignore")

    title: ShortText
    description: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
    assignee: ShortText
    due_date: date
    customer_id: UUID
    priority: TaskPriority = TaskPriority.high


class FollowUpEdits(BaseModel):
    """Fields a reviewer may change before approving. The target customer is fixed by the proposal."""

    model_config = ConfigDict(extra="forbid")

    title: ShortText | None = None
    description: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)] | None = None
    assignee: ShortText | None = None
    due_date: date | None = None
    priority: TaskPriority | None = None


class ApprovalExecuteRequest(BaseModel):
    approval_id: UUID
    changes: FollowUpEdits = Field(default_factory=FollowUpEdits)


class ApprovalRejectRequest(BaseModel):
    approval_id: UUID
    reason: LongText = ""


class ApprovalExecuteResponse(BaseModel):
    status: str
    message: str
    task: BusinessTask


class ApprovalRejectResponse(BaseModel):
    status: str
    message: str


class LoginRequest(BaseModel):
    email: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=254)]
    # Upper bound keeps an attacker from making argon2 hash megabyte-long inputs.
    password: Annotated[str, StringConstraints(min_length=1, max_length=128)]


class ChangePasswordRequest(BaseModel):
    current_password: Annotated[str, StringConstraints(min_length=1, max_length=128)]
    new_password: Annotated[str, StringConstraints(min_length=12, max_length=128)]


class SessionUser(BaseModel):
    id: str
    email: str
    full_name: str
    role: str


class NotificationItem(BaseModel):
    id: str
    title: str
    message: str
    level: str
    is_read: bool
    created_at: str


class AuditLog(BaseModel):
    id: str
    actor: str
    action: str
    entity_type: str
    entity_id: str | None = None
    details: dict
    created_at: str


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    database: str
