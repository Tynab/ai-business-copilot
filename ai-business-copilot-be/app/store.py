"""Data access layer. Works on SQLite (local/tests) and PostgreSQL."""

import json
import logging
import secrets
from datetime import date, timedelta
from typing import Any
from uuid import UUID, uuid4

from pwdlib import PasswordHash

from . import clock
from .config import SETTINGS
from .database import execute_many, session, sql
from .models import BusinessTask, Customer, CustomerCreate, CustomerStatus, TaskCreate, TaskStatus

logger = logging.getLogger("orbit")

SCHEMA = (
    """CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, company TEXT NOT NULL,
      email TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', status TEXT NOT NULL,
      value BIGINT NOT NULL DEFAULT 0, last_contact TEXT NOT NULL, owner TEXT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )""",
    """CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL, priority TEXT NOT NULL, due_date TEXT NOT NULL,
      assignee TEXT NOT NULL, customer_id TEXT REFERENCES customers(id),
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )""",
    """CREATE TABLE IF NOT EXISTS approvals (
      id TEXT PRIMARY KEY, action TEXT NOT NULL, payload TEXT NOT NULL, status TEXT NOT NULL,
      requested_by TEXT NOT NULL, reviewed_by TEXT, created_at TEXT NOT NULL,
      reviewed_at TEXT, task_id TEXT REFERENCES tasks(id)
    )""",
    """CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL,
      entity_type TEXT NOT NULL, entity_id TEXT, details TEXT NOT NULL,
      created_at TEXT NOT NULL
    )""",
    """CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, message TEXT NOT NULL,
      level TEXT NOT NULL, is_read INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
    )""",
    """CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL, role TEXT NOT NULL, is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    )""",
    "CREATE INDEX IF NOT EXISTS idx_customers_status ON customers(status)",
    "CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date)",
    "CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at)",
    "CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at)",
)

DEMO_USERS = (
    ("admin@orbit.local", "Việt Nguyễn", "admin"),
    ("manager@orbit.local", "Ngọc Lan", "manager"),
    ("sales@orbit.local", "Hoàng Nam", "sales"),
    ("viewer@orbit.local", "Minh Anh", "viewer"),
)


def _now() -> str:
    return clock.now_iso()


def init_db() -> None:
    """Create missing tables and seed demo data into an empty database."""
    with session() as db:
        for statement in SCHEMA:
            db.execute(statement)

        if SETTINGS.seed_demo_data and _count(db, "customers") == 0:
            seed(db)

        if _count(db, "users") == 0:
            if not SETTINGS.seed_user_password:
                raise RuntimeError("Database chưa có người dùng: hãy đặt SEED_USER_PASSWORD để tạo tài khoản ban đầu")
            _seed_users(db)


def _seed_users(db: Any) -> None:
    """Create the admin, plus one account per demo role when demo data is on.

    Every account gets its own password and its own salted hash, so knowing one
    demo login never opens another. Generated passwords are logged once.
    """
    hasher = PasswordHash.recommended()
    accounts = [(DEMO_USERS[0], SETTINGS.seed_user_password, SETTINGS.seed_password_generated)]
    if SETTINGS.seed_demo_data:
        for account in DEMO_USERS[1:]:
            configured = SETTINGS.demo_user_passwords.get(account[2], "")
            accounts.append((account, configured or secrets.token_urlsafe(12), not configured))

    rows = []
    generated = []
    for (email, name, role), password, was_generated in accounts:
        rows.append((str(uuid4()), email, name, hasher.hash(password), role, 1, _now()))
        if was_generated:
            generated.append(f"{email} / {password}")
    execute_many(
        db,
        "INSERT INTO users(id,email,full_name,password_hash,role,is_active,created_at) VALUES(?,?,?,?,?,?,?)",
        rows,
    )
    if generated:
        logger.warning(
            "Đã tạo tài khoản với mật khẩu ngẫu nhiên (chỉ hiện một lần, hãy đổi sau khi đăng nhập): %s",
            "; ".join(generated),
        )


def _count(db: Any, table: str) -> int:
    return db.execute(f"SELECT COUNT(*) AS total FROM {table}").fetchone()["total"]  # noqa: S608 - table name is a constant


def seed(db: Any) -> None:
    today = clock.today()
    seed_customers = [
        Customer(
            name="Minh Anh",
            company="Nova Retail",
            email="minhanh@nova.vn",
            phone="0901 234 567",
            status=CustomerStatus.active,
            value=420_000_000,
            last_contact=today - timedelta(days=3),
            owner="Ngọc Lan",
        ),
        Customer(
            name="Quang Huy",
            company="GreenTech",
            email="huy@greentech.vn",
            phone="0902 456 789",
            status=CustomerStatus.at_risk,
            value=280_000_000,
            last_contact=today - timedelta(days=47),
            owner="Hoàng Nam",
        ),
        Customer(
            name="Thu Hà",
            company="Lumière Studio",
            email="ha@lumiere.vn",
            status=CustomerStatus.lead,
            value=155_000_000,
            last_contact=today - timedelta(days=12),
            owner="Ngọc Lan",
        ),
        Customer(
            name="Đức Long",
            company="Apex Logistics",
            email="long@apex.vn",
            status=CustomerStatus.active,
            value=630_000_000,
            last_contact=today - timedelta(days=6),
            owner="Minh Tuấn",
        ),
        Customer(
            name="Bảo Trâm",
            company="Mộc Living",
            email="tram@mocliving.vn",
            status=CustomerStatus.at_risk,
            value=195_000_000,
            last_contact=today - timedelta(days=38),
            owner="Hoàng Nam",
        ),
    ]
    execute_many(
        db,
        "INSERT INTO customers(id,name,company,email,phone,status,value,last_contact,owner) VALUES(?,?,?,?,?,?,?,?,?)",
        [
            (str(c.id), c.name, c.company, c.email, c.phone, c.status.value, c.value, c.last_contact.isoformat(), c.owner)
            for c in seed_customers
        ],
    )
    seed_tasks = [
        BusinessTask(
            title="Gửi proposal Nova Retail",
            description="Hoàn thiện scope triển khai quý III",
            status=TaskStatus.in_progress,
            priority="high",
            due_date=today + timedelta(days=2),
            assignee="Ngọc Lan",
            customer_id=seed_customers[0].id,
        ),
        BusinessTask(
            title="Follow-up GreenTech",
            description="Làm rõ lý do giảm tương tác",
            status=TaskStatus.todo,
            priority="urgent",
            due_date=today - timedelta(days=2),
            assignee="Hoàng Nam",
            customer_id=seed_customers[1].id,
        ),
        BusinessTask(
            title="Demo giải pháp cho Lumière",
            status=TaskStatus.todo,
            priority="medium",
            due_date=today + timedelta(days=5),
            assignee="Ngọc Lan",
            customer_id=seed_customers[2].id,
        ),
        BusinessTask(
            title="Đối soát hợp đồng Apex",
            status=TaskStatus.done,
            priority="medium",
            due_date=today - timedelta(days=1),
            assignee="Minh Tuấn",
            customer_id=seed_customers[3].id,
        ),
        BusinessTask(
            title="Gia hạn dịch vụ Mộc Living",
            status=TaskStatus.in_progress,
            priority="high",
            due_date=today + timedelta(days=1),
            assignee="Hoàng Nam",
            customer_id=seed_customers[4].id,
        ),
    ]
    execute_many(
        db,
        "INSERT INTO tasks(id,title,description,status,priority,due_date,assignee,customer_id) VALUES(?,?,?,?,?,?,?,?)",
        [
            (
                str(t.id),
                t.title,
                t.description,
                t.status.value,
                t.priority,
                t.due_date.isoformat(),
                t.assignee,
                str(t.customer_id) if t.customer_id else None,
            )
            for t in seed_tasks
        ],
    )
    _insert_notification(db, "Dữ liệu khởi tạo sẵn sàng", "Workspace Orbit đã được thiết lập với dữ liệu mẫu.", "info")


def row_customer(row: Any) -> Customer:
    return Customer(
        id=UUID(row["id"]),
        name=row["name"],
        company=row["company"],
        email=row["email"],
        phone=row["phone"],
        status=row["status"],
        value=row["value"],
        last_contact=date.fromisoformat(row["last_contact"]),
        owner=row["owner"],
    )


def row_task(row: Any) -> BusinessTask:
    return BusinessTask(
        id=UUID(row["id"]),
        title=row["title"],
        description=row["description"],
        status=row["status"],
        priority=row["priority"],
        due_date=date.fromisoformat(row["due_date"]),
        assignee=row["assignee"],
        customer_id=UUID(row["customer_id"]) if row["customer_id"] else None,
    )


def list_customers(status: CustomerStatus | str | None = None) -> list[Customer]:
    with session() as db:
        if status is None:
            rows = db.execute("SELECT * FROM customers ORDER BY value DESC").fetchall()
        else:
            value = status.value if isinstance(status, CustomerStatus) else status
            rows = db.execute(sql("SELECT * FROM customers WHERE status = ? ORDER BY value DESC"), (value,)).fetchall()
    return [row_customer(row) for row in rows]


def get_customer(customer_id: UUID | str) -> Customer | None:
    with session() as db:
        row = db.execute(sql("SELECT * FROM customers WHERE id = ?"), (str(customer_id),)).fetchone()
    return row_customer(row) if row else None


def list_tasks() -> list[BusinessTask]:
    with session() as db:
        rows = db.execute("SELECT * FROM tasks ORDER BY due_date").fetchall()
    return [row_task(row) for row in rows]


def add_customer(payload: CustomerCreate, actor: str = "system") -> Customer:
    customer = Customer(**payload.model_dump())
    with session() as db:
        db.execute(
            sql("INSERT INTO customers(id,name,company,email,phone,status,value,last_contact,owner) VALUES(?,?,?,?,?,?,?,?,?)"),
            (
                str(customer.id),
                customer.name,
                customer.company,
                customer.email,
                customer.phone,
                customer.status.value,
                customer.value,
                customer.last_contact.isoformat(),
                customer.owner,
            ),
        )
        _insert_audit(db, actor, "customer.created", "customer", str(customer.id), customer.model_dump(mode="json"))
        _insert_notification(db, "Khách hàng mới", f"{customer.company} đã được thêm vào danh sách.", "info")
    return customer


def add_task(payload: TaskCreate, actor: str = "system", db: Any | None = None) -> BusinessTask:
    task = BusinessTask(**payload.model_dump(mode="json"))
    if db is None:
        with session() as own_db:
            _insert_task(own_db, task, actor)
    else:
        _insert_task(db, task, actor)
    return task


def _insert_task(db: Any, task: BusinessTask, actor: str) -> None:
    db.execute(
        sql("INSERT INTO tasks(id,title,description,status,priority,due_date,assignee,customer_id) VALUES(?,?,?,?,?,?,?,?)"),
        (
            str(task.id),
            task.title,
            task.description,
            task.status.value,
            task.priority,
            task.due_date.isoformat(),
            task.assignee,
            str(task.customer_id) if task.customer_id else None,
        ),
    )
    _insert_audit(db, actor, "task.created", "task", str(task.id), task.model_dump(mode="json"))
    _insert_notification(db, "Công việc mới", f"{task.title} đã được giao cho {task.assignee}.", "success")


def update_task_status(task_id: UUID, status: TaskStatus, actor: str = "system") -> BusinessTask | None:
    with session() as db:
        row = db.execute(sql("SELECT * FROM tasks WHERE id=?"), (str(task_id),)).fetchone()
        if not row:
            return None
        previous = row["status"]
        db.execute(sql("UPDATE tasks SET status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?"), (status.value, str(task_id)))
        _insert_audit(db, actor, "task.status_changed", "task", str(task_id), {"from": previous, "to": status.value})
        row = db.execute(sql("SELECT * FROM tasks WHERE id=?"), (str(task_id),)).fetchone()
    return row_task(row)


def create_pending_approval(action: str, payload: dict, requested_by: str) -> str:
    """Store a Copilot proposal so it can be approved or rejected exactly once."""
    approval_id = str(uuid4())
    with session() as db:
        db.execute(
            sql("INSERT INTO approvals(id,action,payload,status,requested_by,created_at) VALUES(?,?,?,?,?,?)"),
            (approval_id, action, json.dumps(payload, ensure_ascii=False, default=str), "pending", requested_by, _now()),
        )
        _insert_audit(db, requested_by, "approval.requested", "approval", approval_id, {"action": action})
    return approval_id


def get_approval(approval_id: UUID | str) -> dict | None:
    with session() as db:
        row = db.execute(sql("SELECT * FROM approvals WHERE id=?"), (str(approval_id),)).fetchone()
    if not row:
        return None
    return {**dict(row), "payload": json.loads(row["payload"])}


def _claim_approval(db: Any, approval_id: str, status: str, reviewer: str, payload: dict | None = None) -> bool:
    """Move a pending approval to its final status; False if someone already did."""
    if payload is None:
        cursor = db.execute(
            sql("UPDATE approvals SET status=?, reviewed_by=?, reviewed_at=? WHERE id=? AND status='pending'"),
            (status, reviewer, _now(), approval_id),
        )
    else:
        cursor = db.execute(
            sql("UPDATE approvals SET status=?, reviewed_by=?, reviewed_at=?, payload=? WHERE id=? AND status='pending'"),
            (status, reviewer, _now(), json.dumps(payload, ensure_ascii=False, default=str), approval_id),
        )
    return cursor.rowcount == 1


def approve_and_create_task(approval_id: UUID | str, payload: dict, task: TaskCreate, reviewer: str) -> BusinessTask | None:
    """Approve and create the task in one transaction. None if the approval is no longer pending."""
    with session() as db:
        if not _claim_approval(db, str(approval_id), "approved", reviewer, payload):
            return None
        created = add_task(task, reviewer, db=db)
        db.execute(sql("UPDATE approvals SET task_id=? WHERE id=?"), (str(created.id), str(approval_id)))
        _insert_audit(db, reviewer, "approval.approved", "approval", str(approval_id), {"task_id": str(created.id)})
    return created


def reject_approval(approval_id: UUID | str, reason: str, reviewer: str) -> bool:
    with session() as db:
        if not _claim_approval(db, str(approval_id), "rejected", reviewer):
            return False
        _insert_audit(db, reviewer, "approval.rejected", "approval", str(approval_id), {"reason": reason})
    return True


def add_audit(actor: str, action: str, entity_type: str, entity_id: str | None, details: dict) -> None:
    with session() as db:
        _insert_audit(db, actor, action, entity_type, entity_id, details)


def _insert_audit(db: Any, actor: str, action: str, entity_type: str, entity_id: str | None, details: dict) -> None:
    db.execute(
        sql("INSERT INTO audit_logs(id,actor,action,entity_type,entity_id,details,created_at) VALUES(?,?,?,?,?,?,?)"),
        (str(uuid4()), actor, action, entity_type, entity_id, json.dumps(details, ensure_ascii=False, default=str), _now()),
    )


def list_audits(limit: int = 50) -> list[dict]:
    with session() as db:
        rows = db.execute(sql("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?"), (limit,)).fetchall()
    return [{**dict(row), "details": json.loads(row["details"])} for row in rows]


def add_notification(title: str, message: str, level: str) -> None:
    with session() as db:
        _insert_notification(db, title, message, level)


def _insert_notification(db: Any, title: str, message: str, level: str) -> None:
    db.execute(
        sql("INSERT INTO notifications(id,title,message,level,is_read,created_at) VALUES(?,?,?,?,?,?)"),
        (str(uuid4()), title, message, level, 0, _now()),
    )


def list_notifications(limit: int = 30) -> list[dict]:
    with session() as db:
        rows = db.execute(sql("SELECT * FROM notifications ORDER BY created_at DESC LIMIT ?"), (limit,)).fetchall()
    return [{**dict(row), "is_read": bool(row["is_read"])} for row in rows]


def get_user_by_email(email: str) -> dict | None:
    with session() as db:
        row = db.execute(sql("SELECT * FROM users WHERE lower(email)=lower(?)"), (email.strip(),)).fetchone()
    return dict(row) if row else None


def get_user_by_id(user_id: str) -> dict | None:
    with session() as db:
        row = db.execute(sql("SELECT * FROM users WHERE id=?"), (user_id,)).fetchone()
    return dict(row) if row else None


def set_password_hash(user_id: str, password_hash: str, actor: str) -> None:
    with session() as db:
        db.execute(sql("UPDATE users SET password_hash=? WHERE id=?"), (password_hash, user_id))
        _insert_audit(db, actor, "auth.password_changed", "user", user_id, {})
