from datetime import date, timedelta

from app import metrics
from app.models import BusinessTask, Customer

TODAY = date(2026, 6, 15)


def customer(status, value, owner="A"):
    return Customer(name="n", company="c", email="e@x.vn", status=status, value=value, last_contact=TODAY, owner=owner)


def task(status, days):
    return BusinessTask(title="t", status=status, due_date=TODAY + timedelta(days=days), assignee="a")


def test_dashboard_metrics():
    result = metrics.dashboard_metrics(
        [customer("active", 10), customer("at_risk", 5), customer("lead", 1)],
        [task("todo", -1), task("in_progress", 2), task("done", -5)],
        today=TODAY,
    )
    assert result.revenue == 10
    assert result.pipeline_value == 16
    assert result.active_customers == 1
    assert result.at_risk_customers == 1
    assert result.open_tasks == 2
    assert result.overdue_tasks == 1


def test_empty_data():
    result = metrics.dashboard_metrics([], [], today=TODAY)
    assert result.model_dump() == dict.fromkeys(result.model_dump(), 0)
    report = metrics.operations_report([], [])
    assert report.owner_performance == []
    assert report.customer_distribution == {"active": 0, "at_risk": 0, "lead": 0}


def test_operations_report_groups_by_owner():
    report = metrics.operations_report([customer("active", 10, "B"), customer("lead", 5, "A"), customer("lead", 1, "B")], [task("todo", 1)])
    assert [(o.owner, o.portfolio_value, o.customers) for o in report.owner_performance] == [("A", 5, 1), ("B", 11, 2)]
    assert report.task_distribution == {"todo": 1, "in_progress": 0, "done": 0}


def test_overdue_tasks_ignores_done_and_today():
    tasks = [task("todo", -1), task("done", -1), task("todo", 0)]
    assert len(metrics.overdue_tasks(tasks, today=TODAY)) == 1
