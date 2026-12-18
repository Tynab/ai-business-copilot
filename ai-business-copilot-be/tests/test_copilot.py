import json
from datetime import date, timedelta

import httpx
import pytest
from langchain_core.messages import AIMessage
from openai import APIConnectionError

from app import copilot as copilot_module
from app import store
from app.models import ToolTrace


class FakeModel:
    """Stands in for ChatOpenAI and replays scripted AI messages."""

    def __init__(self, replies, captured=None):
        self.replies = list(replies)
        self.captured = captured if captured is not None else {}
        self.seen = []

    def __call__(self, **kwargs):
        self.captured.update(kwargs)
        return self

    def bind_tools(self, tools):
        self.captured["tools"] = [t.name for t in tools]
        return self

    def invoke(self, messages):
        self.seen.append(list(messages))
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply


@pytest.fixture
def with_key(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")
    monkeypatch.setenv("OPENAI_MODEL", "gpt-5-mini")


def use_fake(monkeypatch, *replies):
    fake = FakeModel(replies)
    monkeypatch.setattr(copilot_module, "ChatOpenAI", fake)
    return fake


def test_gpt5_model_does_not_force_temperature(monkeypatch, with_key):
    fake = use_fake(monkeypatch, AIMessage(content="OK"))
    response = copilot_module.run_copilot("Tóm tắt dashboard")
    assert response.answer == "OK"
    assert fake.captured["model"] == "gpt-5-mini"
    assert "temperature" not in fake.captured
    assert fake.captured["timeout"] > 0


def test_system_prompt_contains_today(monkeypatch, with_key):
    fake = use_fake(monkeypatch, AIMessage(content="OK"))
    copilot_module.run_copilot("Hôm nay ngày mấy?")
    assert date.today().isoformat() in fake.seen[0][0].content


def test_content_blocks_are_flattened(monkeypatch, with_key):
    use_fake(
        monkeypatch,
        AIMessage(content=[{"type": "reasoning", "summary": []}, {"type": "text", "text": "Xin "}, {"type": "text", "text": "chào"}]),
    )
    assert copilot_module.run_copilot("Chào").answer == "Xin chào"


def test_tool_round_trip_builds_traces_and_charts(monkeypatch, with_key):
    use_fake(
        monkeypatch,
        AIMessage(content="", tool_calls=[{"name": "get_operations_report", "args": {}, "id": "call-1"}]),
        AIMessage(content="Báo cáo đây"),
    )
    response = copilot_module.run_copilot("Báo cáo")
    assert response.answer == "Báo cáo đây"
    assert [t.tool for t in response.traces] == ["get_operations_report"]
    assert len(response.visualizations) == 3


def test_follow_up_proposal_requires_approval(monkeypatch, with_key):
    customer = store.list_customers()[0]
    due = (date.today() + timedelta(days=3)).isoformat()
    use_fake(
        monkeypatch,
        AIMessage(
            content="",
            tool_calls=[
                {
                    "name": "propose_follow_up_task",
                    "args": {"customer_id": str(customer.id), "assignee": "Ngọc Lan", "due_date": due, "description": "Gọi lại"},
                    "id": "call-1",
                }
            ],
        ),
        AIMessage(content="Đã tạo đề xuất"),
    )
    response = copilot_module.run_copilot("Tạo follow-up")
    assert response.approval is not None
    assert response.approval.action == "create_follow_up_task"
    assert response.approval.payload["customer_name"] == customer.company
    assert response.approval.payload["due_date"] == due
    # Nothing is written until a manager approves.
    assert len(store.list_tasks()) == 5


def test_follow_up_proposal_for_unknown_customer_returns_error():
    result = copilot_module.propose_follow_up_task.invoke(
        {"customer_id": "nope", "assignee": "A", "due_date": "2030-01-01", "description": "x"}
    )
    assert "error" in result


def test_unknown_tool_and_failing_tool_do_not_crash(monkeypatch, with_key):
    use_fake(
        monkeypatch,
        AIMessage(
            content="",
            tool_calls=[
                {"name": "drop_database", "args": {}, "id": "call-1"},
                {"name": "find_inactive_customers", "args": {"inactive_days": "many"}, "id": "call-2"},
            ],
        ),
        AIMessage(content="Xin lỗi"),
    )
    response = copilot_module.run_copilot("Làm gì đó")
    assert response.answer == "Xin lỗi"
    assert all("error" in json.loads(trace.result) for trace in response.traces)
    assert response.visualizations == []


def test_openai_error_returns_friendly_message(monkeypatch, with_key):
    error = APIConnectionError(request=httpx.Request("POST", "https://api.openai.com/v1/chat/completions"))
    use_fake(monkeypatch, error)
    response = copilot_module.run_copilot("Xin chào")
    assert "APIConnectionError" in response.answer


def test_round_limit(monkeypatch, with_key):
    call = AIMessage(content="", tool_calls=[{"name": "get_dashboard_metrics", "args": {}, "id": "c"}])
    use_fake(monkeypatch, *([call] * copilot_module.MAX_TOOL_ROUNDS))
    response = copilot_module.run_copilot("Lặp")
    assert response.answer == "Copilot đã đạt giới hạn số bước xử lý."
    assert len(response.traces) == copilot_module.MAX_TOOL_ROUNDS


def test_build_visualizations_skips_bad_results():
    traces = [
        ToolTrace(tool="get_dashboard_metrics", arguments={}, result="not json"),
        ToolTrace(tool="get_dashboard_metrics", arguments={}, result=json.dumps({"error": "boom"})),
        ToolTrace(tool="get_overdue_tasks", arguments={}, result="[]"),
    ]
    assert copilot_module.build_visualizations(traces) == []


def test_overdue_chart_uses_days_late():
    tasks = copilot_module.get_overdue_tasks.invoke({})
    trace = ToolTrace(tool="get_overdue_tasks", arguments={}, result=json.dumps(tasks))
    chart = copilot_module.build_visualizations([trace])[0]
    assert chart.data == [{"label": "Follow-up GreenTech", "value": 2}]


def test_web_research_uses_current_openai_web_search_tool(monkeypatch, with_key):
    captured = {}

    class FakeResponses:
        def create(self, **kwargs):
            captured.update(kwargs)
            return type("Response", (), {"output_text": "Tin AI CRM mới nhất"})()

    class FakeOpenAI:
        def __init__(self, **kwargs):
            captured["client"] = kwargs
            self.responses = FakeResponses()

    monkeypatch.setattr(copilot_module, "OpenAI", FakeOpenAI)
    result = copilot_module.research_web.invoke({"query": "tin mới về AI CRM"})
    assert result == "Tin AI CRM mới nhất"
    assert captured["model"] == "gpt-5-mini"
    assert captured["tools"] == [{"type": "web_search"}]
    assert captured["client"]["timeout"] > 0


def test_web_research_without_key():
    assert "OPENAI_API_KEY" in copilot_module.research_web.invoke({"query": "x"})


def test_local_fallback_with_no_overdue_tasks(monkeypatch):
    monkeypatch.setattr(store, "list_tasks", lambda: [])
    response = copilot_module.local_demo_response("Có việc nào quá hạn không?")
    assert response.answer == "Hiện không có công việc nào quá hạn."
    assert response.visualizations == []
