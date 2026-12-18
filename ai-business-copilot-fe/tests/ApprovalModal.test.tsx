import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ApprovalModal } from "@/components/ApprovalModal";
import { api, ApiError } from "@/lib/api";
import { localISODate } from "@/lib/format";
import type { ApprovalProposal, BusinessTask } from "@/lib/types";

const tomorrow = () => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return localISODate(date);
};

const proposal = (dueDate: string): ApprovalProposal => ({
  id: "a1",
  action: "create_follow_up_task",
  reason: "Cần xác nhận",
  payload: {
    customer_id: "c1",
    customer_name: "Alpha",
    title: "Follow-up Alpha",
    description: "Gọi lại",
    assignee: "An",
    due_date: dueDate,
    priority: "high",
  },
});

describe("ApprovalModal", () => {
  it("submits the edited task", async () => {
    const task = { id: "t9", title: "Follow-up Alpha" } as BusinessTask;
    const execute = vi.spyOn(api, "executeApproval").mockResolvedValue({ status: "executed", message: "ok", task });
    const onApproved = vi.fn();
    render(
      <ApprovalModal
        approval={proposal(tomorrow())}
        onClose={vi.fn()}
        onApproved={onApproved}
        onRejected={vi.fn()}
        onAlreadyHandled={vi.fn()}
      />,
    );
    expect(screen.getByText("Alpha")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Mức ưu tiên"), "low");
    await userEvent.click(screen.getByRole("button", { name: /Phê duyệt/ }));
    expect(execute).toHaveBeenCalledWith("a1", {
      title: "Follow-up Alpha",
      description: "Gọi lại",
      assignee: "An",
      due_date: tomorrow(),
      priority: "low",
    });
    expect(onApproved).toHaveBeenCalledWith(task);
  });

  it("blocks approval when the deadline is in the past", () => {
    render(
      <ApprovalModal
        approval={proposal("2020-01-01")}
        onClose={vi.fn()}
        onApproved={vi.fn()}
        onRejected={vi.fn()}
        onAlreadyHandled={vi.fn()}
      />,
    );
    expect(screen.getByText("Deadline đã ở trong quá khứ")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Phê duyệt/ })).toBeDisabled();
  });

  it("asks for missing fields", async () => {
    const execute = vi.spyOn(api, "executeApproval");
    render(
      <ApprovalModal
        approval={proposal(tomorrow())}
        onClose={vi.fn()}
        onApproved={vi.fn()}
        onRejected={vi.fn()}
        onAlreadyHandled={vi.fn()}
      />,
    );
    await userEvent.clear(screen.getByLabelText("Người phụ trách"));
    await userEvent.click(screen.getByRole("button", { name: /Phê duyệt/ }));
    expect(screen.getByRole("alert")).toHaveTextContent("điền đầy đủ");
    expect(execute).not.toHaveBeenCalled();
  });

  it("records a rejection on the server", async () => {
    const reject = vi.spyOn(api, "rejectApproval").mockResolvedValue({ status: "rejected", message: "ok" });
    const onRejected = vi.fn();
    render(
      <ApprovalModal
        approval={proposal(tomorrow())}
        onClose={vi.fn()}
        onApproved={vi.fn()}
        onRejected={onRejected}
        onAlreadyHandled={vi.fn()}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Từ chối" }));
    expect(reject).toHaveBeenCalledWith("a1");
    expect(onRejected).toHaveBeenCalled();
  });

  it("reports a proposal someone already handled instead of creating another task", async () => {
    vi.spyOn(api, "executeApproval").mockRejectedValue(new ApiError("Đề xuất này đã được xử lý trước đó", 409));
    const onApproved = vi.fn();
    const onAlreadyHandled = vi.fn();
    render(
      <ApprovalModal
        approval={proposal(tomorrow())}
        onClose={vi.fn()}
        onApproved={onApproved}
        onRejected={vi.fn()}
        onAlreadyHandled={onAlreadyHandled}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /Phê duyệt/ }));
    expect(onAlreadyHandled).toHaveBeenCalled();
    expect(onApproved).not.toHaveBeenCalled();
  });

  it("closes on Escape", () => {
    const onClose = vi.fn();
    render(
      <ApprovalModal
        approval={proposal(tomorrow())}
        onClose={onClose}
        onApproved={vi.fn()}
        onRejected={vi.fn()}
        onAlreadyHandled={vi.fn()}
      />,
    );
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });
});
