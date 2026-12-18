import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Copilot } from "@/components/Copilot";
import { api, ApiError } from "@/lib/api";
import type { CopilotResponse } from "@/lib/types";

const RESPONSE: CopilotResponse = {
  answer: "Có 1 công việc quá hạn.",
  traces: [{ tool: "list_overdue_tasks", arguments: {}, result: "[]" }],
  visualizations: [{ type: "kpi", title: "Tổng quan", data: [{ label: "Quá hạn", value: 1 }] }],
  approval: {
    id: "a1",
    action: "create_follow_up_task",
    reason: "Tạo việc follow-up",
    payload: { customer_id: "c1", title: "Follow-up", description: "Gọi", assignee: "An", due_date: "2099-01-01", priority: "high" },
  },
};

describe("Copilot", () => {
  it("greets the signed-in user by name", () => {
    render(<Copilot userName="Lan Nguyễn" canApprove onTaskCreated={vi.fn()} />);
    expect(screen.getByText(/Chào Lan!/)).toBeInTheDocument();
  });

  it("sends a question and renders the answer, tools and charts", async () => {
    const copilot = vi.spyOn(api, "copilot").mockResolvedValue(RESPONSE);
    render(<Copilot userName="Lan" canApprove onTaskCreated={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Câu hỏi cho Copilot"), "Có việc quá hạn không?{Enter}");
    expect(copilot).toHaveBeenCalledWith("Có việc quá hạn không?");
    expect(await screen.findByText("Có 1 công việc quá hạn.")).toBeInTheDocument();
    expect(screen.getByText(/Đã dùng 1 công cụ/)).toBeInTheDocument();
    expect(screen.getByText("Quá hạn")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kiểm tra" })).toBeInTheDocument();
  });

  it("only lets approvers review proposals", async () => {
    vi.spyOn(api, "copilot").mockResolvedValue(RESPONSE);
    render(<Copilot userName="Lan" canApprove={false} onTaskCreated={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Có công việc nào quá hạn?" }));
    expect(await screen.findByText("Chờ quản lý phê duyệt")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Kiểm tra" })).not.toBeInTheDocument();
  });

  it("shows errors inline", async () => {
    vi.spyOn(api, "copilot").mockRejectedValue(new ApiError("Hết hạn mức", 503));
    render(<Copilot userName="Lan" canApprove onTaskCreated={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Câu hỏi cho Copilot"), "Xin chào{Enter}");
    expect(await screen.findByText("Không thể xử lý yêu cầu: Hết hạn mức")).toBeInTheDocument();
  });

  it("opens the approval modal and reports the created task", async () => {
    vi.spyOn(api, "copilot").mockResolvedValue(RESPONSE);
    vi.spyOn(api, "executeApproval").mockResolvedValue({
      status: "executed",
      message: "ok",
      task: { id: "t1", title: "Follow-up" } as never,
    });
    const onTaskCreated = vi.fn();
    render(<Copilot userName="Lan" canApprove onTaskCreated={onTaskCreated} />);
    await userEvent.type(screen.getByLabelText("Câu hỏi cho Copilot"), "Tạo follow-up{Enter}");
    await userEvent.click(await screen.findByRole("button", { name: "Kiểm tra" }));
    await userEvent.click(screen.getByRole("button", { name: /Phê duyệt/ }));
    expect(onTaskCreated).toHaveBeenCalled();
    expect(await screen.findByText(/Đã phê duyệt và tạo công việc/)).toBeInTheDocument();
    // The proposal is settled: it cannot be approved a second time.
    expect(screen.getByText("Đã phê duyệt")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Kiểm tra" })).not.toBeInTheDocument();
  });

  it("settles a proposal that was already handled elsewhere", async () => {
    vi.spyOn(api, "copilot").mockResolvedValue(RESPONSE);
    vi.spyOn(api, "rejectApproval").mockRejectedValue(new ApiError("Đề xuất này đã được xử lý trước đó", 409));
    render(<Copilot userName="Lan" canApprove onTaskCreated={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Câu hỏi cho Copilot"), "Tạo follow-up{Enter}");
    await userEvent.click(await screen.findByRole("button", { name: "Kiểm tra" }));
    await userEvent.click(screen.getByRole("button", { name: "Từ chối" }));
    expect(await screen.findByText("Đã được xử lý trước đó")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Kiểm tra" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
