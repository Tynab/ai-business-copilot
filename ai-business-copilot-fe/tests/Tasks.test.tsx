import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Tasks } from "@/components/Tasks";
import { api, ApiError } from "@/lib/api";
import type { BusinessTask } from "@/lib/types";

const TASK: BusinessTask = {
  id: "t1",
  title: "Gọi lại khách",
  description: "",
  status: "todo",
  priority: "urgent",
  due_date: "2026-12-31",
  assignee: "An",
};

function Harness({ canEdit = true, onChanged }: { canEdit?: boolean; onChanged?: () => void }) {
  const [tasks, setTasks] = useState([TASK]);
  return <Tasks tasks={tasks} setTasks={setTasks} canEdit={canEdit} onChanged={onChanged} />;
}

const column = (name: string) => screen.getByRole("region", { name });

describe("Tasks board", () => {
  it("shows Vietnamese priority labels", () => {
    render(<Harness />);
    expect(screen.getByText("Khẩn cấp")).toBeInTheDocument();
  });

  it("moves a task and keeps the server's copy", async () => {
    vi.spyOn(api, "updateTask").mockResolvedValue({ ...TASK, status: "in_progress" });
    const onChanged = vi.fn();
    render(<Harness onChanged={onChanged} />);
    await userEvent.click(within(column("Cần làm")).getByRole("button", { name: "Đang thực hiện" }));
    expect(within(column("Đang thực hiện")).getByText("Gọi lại khách")).toBeInTheDocument();
    expect(onChanged).toHaveBeenCalled();
  });

  it("puts the task back and explains when saving fails", async () => {
    vi.spyOn(api, "updateTask").mockRejectedValue(new ApiError("Không có quyền", 403));
    render(<Harness />);
    await userEvent.click(within(column("Cần làm")).getByRole("button", { name: "Hoàn thành" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Không có quyền");
    expect(within(column("Cần làm")).getByText("Gọi lại khách")).toBeInTheDocument();
  });

  it("hides move buttons for read-only roles", () => {
    render(<Harness canEdit={false} />);
    expect(screen.queryByRole("button", { name: "Hoàn thành" })).not.toBeInTheDocument();
  });
});
