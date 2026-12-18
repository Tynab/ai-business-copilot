import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import Home from "@/app/page";
import { api, ApiError } from "@/lib/api";
import type { SessionUser } from "@/lib/types";

const ADMIN: SessionUser = { id: "u1", email: "admin@orbit.local", full_name: "Lan Nguyễn", role: "admin" };

function mockData() {
  vi.spyOn(api, "dashboard").mockResolvedValue({
    revenue: 1_000_000,
    active_customers: 1,
    at_risk_customers: 1,
    open_tasks: 1,
    overdue_tasks: 0,
    pipeline_value: 2_000_000,
  });
  vi.spyOn(api, "customers").mockResolvedValue([
    {
      id: "c1",
      name: "An",
      company: "Alpha",
      email: "an@alpha.vn",
      phone: "",
      status: "at_risk",
      value: 1_000_000,
      last_contact: "2026-11-01",
      owner: "Bình",
    },
  ]);
  vi.spyOn(api, "tasks").mockResolvedValue([
    { id: "t1", title: "Gọi Alpha", description: "", status: "todo", priority: "high", due_date: "2099-01-01", assignee: "Bình" },
  ]);
  vi.spyOn(api, "notifications").mockResolvedValue([
    { id: "n1", title: "Khách mới", message: "Alpha", level: "info", is_read: false, created_at: "2026-12-01T00:00:00Z" },
  ]);
  vi.spyOn(api, "operationsReport").mockResolvedValue({
    customer_distribution: { active: 0, at_risk: 1, lead: 0 },
    task_distribution: { todo: 1, in_progress: 0, done: 0 },
    owner_performance: [{ owner: "Bình", portfolio_value: 1_000_000, customers: 1 }],
  });
  vi.spyOn(api, "auditLogs").mockResolvedValue([
    {
      id: "a1",
      actor: "admin@orbit.local",
      action: "customer.created",
      entity_type: "customer",
      details: {},
      created_at: "2026-12-01T00:00:00Z",
    },
  ]);
}

describe("Home", () => {
  beforeEach(() => mockData());

  it("shows the login screen without a session", async () => {
    vi.spyOn(api, "me").mockRejectedValue(new ApiError("Unauthorized", 401));
    render(<Home />);
    expect(await screen.findByRole("heading", { name: "Đăng nhập vào Orbit" })).toBeInTheDocument();
  });

  it("loads the workspace and moves between views", async () => {
    vi.spyOn(api, "me").mockResolvedValue(ADMIN);
    render(<Home />);
    expect(await screen.findByText(/, Lan\./)).toBeInTheDocument();
    expect(await screen.findByText("Gọi Alpha")).toBeInTheDocument();

    const nav = screen.getByRole("navigation");
    await userEvent.click(within(nav).getByRole("button", { name: /Báo cáo/ }));
    expect(screen.getByText("Danh mục theo nhân viên")).toBeInTheDocument();

    await userEvent.click(within(nav).getByRole("button", { name: /Hoạt động/ }));
    expect(screen.getByText("customer.created")).toBeInTheDocument();
    expect(screen.getByText("1 thông báo chưa đọc")).toBeInTheDocument();

    await userEvent.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("heading", { level: 1, name: "Khách hàng" })).toBeInTheDocument();
  });

  it("keeps what loaded and warns when one request fails", async () => {
    vi.spyOn(api, "me").mockResolvedValue(ADMIN);
    vi.spyOn(api, "operationsReport").mockRejectedValue(new ApiError("Báo cáo lỗi", 500));
    render(<Home />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Báo cáo lỗi");
    expect(screen.getByText("Gọi Alpha")).toBeInTheDocument();
  });

  it("returns to the login screen when the session expires", async () => {
    vi.spyOn(api, "me").mockResolvedValue(ADMIN);
    vi.spyOn(api, "tasks").mockRejectedValue(new ApiError("Hết phiên", 401));
    render(<Home />);
    expect(await screen.findByRole("heading", { name: "Đăng nhập vào Orbit" })).toBeInTheDocument();
  });

  it("returns to the login screen when any request reports an expired session", async () => {
    vi.spyOn(api, "me").mockResolvedValue(ADMIN);
    vi.spyOn(api, "dashboard").mockRejectedValue(new ApiError("Lỗi máy chủ", 500));
    vi.spyOn(api, "tasks").mockRejectedValue(new ApiError("Hết phiên", 401));
    render(<Home />);
    expect(await screen.findByRole("heading", { name: "Đăng nhập vào Orbit" })).toBeInTheDocument();
  });

  it("drops a load that finishes after logout so the next user never sees it", async () => {
    vi.spyOn(api, "me").mockResolvedValue(ADMIN);
    let finishOldLoad: (tasks: never[]) => void = () => {};
    const tasks = vi
      .spyOn(api, "tasks")
      .mockImplementationOnce(() => new Promise((resolve) => (finishOldLoad = resolve as never)))
      .mockImplementation(() => new Promise(() => {}));
    vi.spyOn(api, "logout").mockResolvedValue(undefined);
    vi.spyOn(api, "login").mockResolvedValue({ ...ADMIN, id: "u2", full_name: "Bình Trần", role: "sales" });
    render(<Home />);
    await screen.findByText(/, Lan\./);
    await act(async () => {
      await userEvent.click(screen.getByRole("button", { name: "Đăng xuất" }));
    });
    await screen.findByRole("heading", { name: "Đăng nhập vào Orbit" });
    await act(async () => {
      finishOldLoad([
        {
          id: "old",
          title: "Việc của người trước",
          description: "",
          status: "todo",
          priority: "high",
          due_date: "2099-01-01",
          assignee: "Lan",
        },
      ] as never[]);
    });

    await userEvent.clear(screen.getByLabelText("Email công việc"));
    await userEvent.type(screen.getByLabelText("Email công việc"), "sales@orbit.local");
    await userEvent.type(screen.getByLabelText("Mật khẩu"), "a-password-123");
    await userEvent.click(screen.getByRole("button", { name: /Đăng nhập/ }));
    await screen.findByText(/, Bình\./);
    await userEvent.click(within(screen.getByRole("navigation")).getByRole("button", { name: /Công việc/ }));
    expect(tasks).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Việc của người trước")).not.toBeInTheDocument();
  });

  it("signs out even if the server cannot be reached", async () => {
    vi.spyOn(api, "me").mockResolvedValue(ADMIN);
    vi.spyOn(api, "logout").mockRejectedValue(new ApiError("offline", 0));
    render(<Home />);
    await screen.findByText("Gọi Alpha");
    await act(async () => {
      await userEvent.click(screen.getByRole("button", { name: "Đăng xuất" }));
    });
    await waitFor(() => expect(screen.getByRole("heading", { name: "Đăng nhập vào Orbit" })).toBeInTheDocument());
  });

  it("hides the audit log from sales staff", async () => {
    vi.spyOn(api, "me").mockResolvedValue({ ...ADMIN, role: "sales" });
    const auditLogs = vi.spyOn(api, "auditLogs");
    render(<Home />);
    await screen.findByText("Gọi Alpha");
    expect(auditLogs).not.toHaveBeenCalled();
  });
});
