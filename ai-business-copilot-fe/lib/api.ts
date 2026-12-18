import type {
  ApprovalChanges,
  ApprovalExecuteResponse,
  ApprovalRejectResponse,
  AuditLog,
  BusinessTask,
  CopilotResponse,
  Customer,
  CustomerInput,
  DashboardMetrics,
  NotificationItem,
  OperationsReport,
  SessionUser,
  TaskStatus,
} from "./types";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "/api";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const isUnauthorized = (error: unknown) => error instanceof ApiError && error.status === 401;

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      credentials: "include",
      headers: { "Content-Type": "application/json", ...options?.headers },
    });
  } catch {
    throw new ApiError("Không kết nối được tới API Orbit.", 0);
  }
  if (!response.ok) {
    let detail = `API Orbit trả về lỗi ${response.status}`;
    try {
      const body = await response.json();
      if (typeof body?.detail === "string") detail = body.detail;
    } catch {
      // Body is not JSON: keep the generic message.
    }
    throw new ApiError(detail, response.status);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

const post = (body?: unknown): RequestInit => ({
  method: "POST",
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const api = {
  login: (email: string, password: string) => request<SessionUser>("/auth/login", post({ email, password })),
  me: () => request<SessionUser>("/auth/me"),
  logout: () => request<void>("/auth/logout", post()),
  dashboard: () => request<DashboardMetrics>("/dashboard"),
  customers: () => request<Customer[]>("/customers"),
  createCustomer: (input: CustomerInput) => request<Customer>("/customers", post(input)),
  tasks: () => request<BusinessTask[]>("/tasks"),
  updateTask: (id: string, status: TaskStatus) =>
    request<BusinessTask>(`/tasks/${encodeURIComponent(id)}/status?status=${encodeURIComponent(status)}`, { method: "PATCH" }),
  copilot: (message: string) => request<CopilotResponse>("/copilot", post({ message })),
  executeApproval: (approvalId: string, changes: ApprovalChanges = {}) =>
    request<ApprovalExecuteResponse>("/approvals/execute", post({ approval_id: approvalId, changes })),
  rejectApproval: (approvalId: string, reason = "") =>
    request<ApprovalRejectResponse>("/approvals/reject", post({ approval_id: approvalId, reason })),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>("/auth/password", post({ current_password: currentPassword, new_password: newPassword })),
  notifications: () => request<NotificationItem[]>("/notifications"),
  auditLogs: () => request<AuditLog[]>("/audit-logs"),
  operationsReport: () => request<OperationsReport>("/reports/operations"),
};
