"""KPI and report calculations shared by the REST API and the Copilot tools."""

from datetime import date

from . import clock
from .models import (
    BusinessTask,
    Customer,
    CustomerStatus,
    DashboardMetrics,
    OperationsReport,
    OwnerPerformance,
    TaskStatus,
)


def dashboard_metrics(customers: list[Customer], tasks: list[BusinessTask], today: date | None = None) -> DashboardMetrics:
    today = today or clock.today()
    open_tasks = [task for task in tasks if task.status != TaskStatus.done]
    return DashboardMetrics(
        revenue=sum(c.value for c in customers if c.status == CustomerStatus.active),
        active_customers=sum(c.status == CustomerStatus.active for c in customers),
        at_risk_customers=sum(c.status == CustomerStatus.at_risk for c in customers),
        open_tasks=len(open_tasks),
        overdue_tasks=sum(task.due_date < today for task in open_tasks),
        pipeline_value=sum(c.value for c in customers),
    )


def operations_report(customers: list[Customer], tasks: list[BusinessTask]) -> OperationsReport:
    owners = sorted({c.owner for c in customers})
    return OperationsReport(
        customer_distribution={status.value: sum(c.status == status for c in customers) for status in CustomerStatus},
        task_distribution={status.value: sum(t.status == status for t in tasks) for status in TaskStatus},
        owner_performance=[
            OwnerPerformance(
                owner=owner,
                portfolio_value=sum(c.value for c in customers if c.owner == owner),
                customers=sum(c.owner == owner for c in customers),
            )
            for owner in owners
        ],
    )


def overdue_tasks(tasks: list[BusinessTask], today: date | None = None) -> list[BusinessTask]:
    today = today or clock.today()
    return [task for task in tasks if task.status != TaskStatus.done and task.due_date < today]
