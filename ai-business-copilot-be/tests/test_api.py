import pytest

from tests.conftest import TEST_PASSWORD, future, past

PROTECTED_ENDPOINTS = [
    ("get", "/api/auth/me"),
    ("get", "/api/dashboard"),
    ("get", "/api/customers"),
    ("get", "/api/tasks"),
    ("get", "/api/notifications"),
    ("get", "/api/reports/operations"),
    ("get", "/api/audit-logs"),
    ("post", "/api/copilot"),
    ("post", "/api/customers"),
    ("post", "/api/tasks"),
    ("post", "/api/approvals/execute"),
    ("post", "/api/approvals/reject"),
]


def follow_up_payload(customer_id: str, **overrides) -> dict:
    payload = {
        "title": "Follow-up approval test",
        "description": "Test approval workflow",
        "assignee": "Ngọc Lan",
        "due_date": future(),
        "customer_id": customer_id,
        "priority": "high",
    }
    payload.update(overrides)
    return payload


def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["database"] in {"sqlite", "postgresql"}


@pytest.mark.parametrize(("method", "path"), PROTECTED_ENDPOINTS)
def test_endpoints_require_login(client, method, path):
    response = getattr(client, method)(path, **({"json": {}} if method == "post" else {}))
    assert response.status_code == 401


def test_dashboard_matches_seed_data(admin):
    body = admin.get("/api/dashboard").json()
    assert body == {
        "revenue": 1_050_000_000,
        "active_customers": 2,
        "at_risk_customers": 2,
        "open_tasks": 4,
        "overdue_tasks": 1,
        "pipeline_value": 1_680_000_000,
    }


def test_lists_and_status_filter(admin):
    assert len(admin.get("/api/customers").json()) == 5
    assert len(admin.get("/api/tasks").json()) == 5
    at_risk = admin.get("/api/customers", params={"status": "at_risk"}).json()
    assert {c["company"] for c in at_risk} == {"GreenTech", "Mộc Living"}
    assert admin.get("/api/customers", params={"status": "unknown"}).status_code == 422


def test_login_sets_http_only_cookie(client):
    response = client.post("/api/auth/login", json={"email": "ADMIN@orbit.local", "password": TEST_PASSWORD})
    assert response.status_code == 200
    assert response.json()["role"] == "admin"
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie


def test_login_logout_and_protected_route(admin):
    assert admin.get("/api/auth/me").status_code == 200
    assert admin.post("/api/auth/logout").status_code == 204
    assert admin.get("/api/dashboard").status_code == 401


def test_logout_without_session_still_succeeds(client):
    assert client.post("/api/auth/logout").status_code == 204


def test_tampered_cookie_is_rejected(client):
    client.cookies.set("orbit_session", "not-a-jwt")
    assert client.get("/api/auth/me").status_code == 401


@pytest.mark.parametrize("email", ["admin@orbit.local", "nobody@orbit.local"])
def test_invalid_login(client, email):
    response = client.post("/api/auth/login", json={"email": email, "password": "wrong"})
    assert response.status_code == 401
    assert response.json()["detail"] == "Email hoặc mật khẩu không đúng"


def test_login_is_rate_limited_after_repeated_failures(client):
    for _ in range(5):
        assert client.post("/api/auth/login", json={"email": "admin@orbit.local", "password": "wrong"}).status_code == 401
    blocked = client.post("/api/auth/login", json={"email": "admin@orbit.local", "password": TEST_PASSWORD})
    assert blocked.status_code == 429
    assert int(blocked.headers["retry-after"]) > 0
    # Another account from the same address is not affected.
    assert client.post("/api/auth/login", json={"email": "viewer@orbit.local", "password": TEST_PASSWORD}).status_code == 200


def test_rate_limit_ignores_forged_forwarding_headers_and_email_case(client):
    for index in range(5):
        response = client.post(
            "/api/auth/login",
            json={"email": "Admin@Orbit.local", "password": "wrong"},
            headers={"X-Forwarded-For": f"10.0.0.{index}"},
        )
        assert response.status_code == 401
    blocked = client.post(
        "/api/auth/login",
        json={"email": "admin@orbit.local", "password": TEST_PASSWORD},
        headers={"X-Forwarded-For": "10.9.9.9"},
    )
    assert blocked.status_code == 429


def test_successful_login_resets_failures(client):
    for _ in range(4):
        client.post("/api/auth/login", json={"email": "admin@orbit.local", "password": "wrong"})
    assert client.post("/api/auth/login", json={"email": "admin@orbit.local", "password": TEST_PASSWORD}).status_code == 200
    for _ in range(4):
        assert client.post("/api/auth/login", json={"email": "admin@orbit.local", "password": "wrong"}).status_code == 401


def test_overlong_password_is_rejected_before_hashing(client):
    response = client.post("/api/auth/login", json={"email": "admin@orbit.local", "password": "x" * 129})
    assert response.status_code == 422


def test_create_customer_and_audit(admin):
    response = admin.post(
        "/api/customers", json={"name": "An", "company": "Sao Mai", "email": "an@saomai.vn", "value": 50_000_000, "owner": "Ngọc Lan"}
    )
    assert response.status_code == 201
    customer = response.json()
    assert customer["status"] == "lead"
    assert any(c["id"] == customer["id"] for c in admin.get("/api/customers").json())
    audits = admin.get("/api/audit-logs").json()
    assert any(a["action"] == "customer.created" and a["entity_id"] == customer["id"] for a in audits)


@pytest.mark.parametrize(
    "payload",
    [
        {"name": "An", "company": "Sao Mai", "email": "not-an-email"},
        {"name": "An", "company": "Sao Mai", "email": "an@saomai.vn", "value": -1},
        {"name": "  ", "company": "Sao Mai", "email": "an@saomai.vn"},
        {"name": "An", "company": "Sao Mai", "email": "an@saomai.vn", "status": "vip"},
    ],
)
def test_create_customer_validation(admin, payload):
    assert admin.post("/api/customers", json=payload).status_code == 422


def test_create_task_and_change_status(admin):
    customer_id = admin.get("/api/customers").json()[0]["id"]
    response = admin.post(
        "/api/tasks",
        json={"title": "Gọi khách", "due_date": future(), "assignee": "Hoàng Nam", "customer_id": customer_id, "priority": "low"},
    )
    assert response.status_code == 201
    task = response.json()

    updated = admin.patch(f"/api/tasks/{task['id']}/status", params={"status": "done"})
    assert updated.status_code == 200
    assert updated.json()["status"] == "done"
    audit = next(a for a in admin.get("/api/audit-logs").json() if a["action"] == "task.status_changed")
    assert audit["details"] == {"from": "todo", "to": "done"}


def test_create_task_validation(admin):
    assert admin.post("/api/tasks", json={"title": "X", "due_date": future(), "assignee": "A", "priority": "whenever"}).status_code == 422
    missing_customer = admin.post(
        "/api/tasks", json={"title": "X", "due_date": future(), "assignee": "A", "customer_id": "00000000-0000-0000-0000-000000000000"}
    )
    assert missing_customer.status_code == 404


def test_patch_unknown_task_returns_404(admin):
    response = admin.patch("/api/tasks/00000000-0000-0000-0000-000000000000/status", params={"status": "done"})
    assert response.status_code == 404


def test_viewer_is_read_only(client, login):
    login("viewer")
    assert client.get("/api/dashboard").status_code == 200
    assert client.post("/api/customers", json={"name": "V", "company": "No Write", "email": "v@example.com"}).status_code == 403
    assert client.post("/api/tasks", json={"title": "X", "due_date": future(), "assignee": "A"}).status_code == 403
    task_id = client.get("/api/tasks").json()[0]["id"]
    assert client.patch(f"/api/tasks/{task_id}/status", params={"status": "done"}).status_code == 403
    assert client.get("/api/audit-logs").status_code == 403


def test_sales_can_write_but_not_approve(client, login):
    login("sales")
    customer_id = client.get("/api/customers").json()[0]["id"]
    assert client.post("/api/tasks", json={"title": "Sales task", "due_date": future(), "assignee": "Hoàng Nam"}).status_code == 201
    response = client.post("/api/approvals/execute", json={"action": "create_follow_up_task", "payload": follow_up_payload(customer_id)})
    assert response.status_code == 403


def test_execute_follow_up_approval(admin):
    customer_id = admin.get("/api/customers").json()[0]["id"]
    response = admin.post(
        "/api/approvals/execute",
        json={"action": "create_follow_up_task", "payload": follow_up_payload(customer_id, customer_name="Nova Retail")},
    )
    assert response.status_code == 201
    body = response.json()
    assert body["status"] == "approved"
    assert body["task"]["title"] == "Follow-up approval test"
    assert body["task"]["priority"] == "high"
    assert any(t["id"] == body["task"]["id"] for t in admin.get("/api/tasks").json())
    actions = {a["action"] for a in admin.get("/api/audit-logs").json()}
    assert {"task.created", "approval.approved"} <= actions


@pytest.mark.parametrize(
    ("overrides", "status"),
    [
        ({"due_date": past()}, 422),
        ({"title": ""}, 422),
        ({"priority": "whenever"}, 422),
        ({"due_date": "not-a-date"}, 422),
        ({"customer_id": "not-a-uuid"}, 422),
        ({"customer_id": "00000000-0000-0000-0000-000000000000"}, 404),
    ],
)
def test_execute_approval_validation(admin, overrides, status):
    payload = follow_up_payload(admin.get("/api/customers").json()[0]["id"])
    payload.update(overrides)
    response = admin.post("/api/approvals/execute", json={"action": "create_follow_up_task", "payload": payload})
    assert response.status_code == status


def test_execute_approval_missing_fields(admin):
    response = admin.post("/api/approvals/execute", json={"action": "create_follow_up_task", "payload": {}})
    assert response.status_code == 422
    assert "assignee" in response.json()["detail"]


def test_unsupported_approval_action(admin):
    assert admin.post("/api/approvals/execute", json={"action": "delete_everything", "payload": {}}).status_code == 400
    assert admin.post("/api/approvals/reject", json={"action": "delete_everything"}).status_code == 400


def test_reject_approval_is_recorded(admin):
    customer_id = admin.get("/api/customers").json()[0]["id"]
    tasks_before = len(admin.get("/api/tasks").json())
    response = admin.post(
        "/api/approvals/reject", json={"action": "create_follow_up_task", "payload": follow_up_payload(customer_id), "reason": "Chưa cần"}
    )
    assert response.status_code == 200
    assert response.json()["status"] == "rejected"
    assert len(admin.get("/api/tasks").json()) == tasks_before
    assert any(a["action"] == "approval.rejected" for a in admin.get("/api/audit-logs").json())


def test_reports_and_notifications(admin):
    report = admin.get("/api/reports/operations").json()
    assert report["customer_distribution"] == {"active": 2, "at_risk": 2, "lead": 1}
    assert report["task_distribution"] == {"todo": 2, "in_progress": 2, "done": 1}
    assert {item["owner"] for item in report["owner_performance"]} == {"Ngọc Lan", "Hoàng Nam", "Minh Tuấn"}
    notifications = admin.get("/api/notifications").json()
    assert notifications and isinstance(notifications[0]["is_read"], bool)


@pytest.mark.parametrize(
    ("message", "tool"),
    [
        ("Có task nào quá hạn?", "get_overdue_tasks"),
        ("Khách hàng nào chưa liên hệ 30 ngày?", "find_inactive_customers"),
        ("Cho tôi báo cáo thống kê và biểu đồ vận hành", "get_operations_report"),
        ("Tóm tắt tình hình doanh nghiệp", "get_dashboard_metrics"),
    ],
)
def test_copilot_local_fallback(admin, message, tool):
    response = admin.post("/api/copilot", json={"message": message})
    assert response.status_code == 200
    body = response.json()
    assert body["traces"][0]["tool"] == tool
    assert body["visualizations"] and all(chart["data"] for chart in body["visualizations"])


def test_copilot_web_question_without_key(admin):
    body = admin.post("/api/copilot", json={"message": "Tìm trên web tin mới về AI CRM"}).json()
    assert "OPENAI_API_KEY" in body["answer"]
    assert body["traces"] == []


def test_copilot_report_charts(admin):
    body = admin.post("/api/copilot", json={"message": "Cho tôi báo cáo thống kê"}).json()
    assert {chart["type"] for chart in body["visualizations"]} == {"donut", "bar"}


@pytest.mark.parametrize("message", ["", "   ", "x" * 2001])
def test_copilot_rejects_empty_or_long_messages(admin, message):
    assert admin.post("/api/copilot", json={"message": message}).status_code == 422
