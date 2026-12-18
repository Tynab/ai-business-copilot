import { beforeEach, describe, expect, it, vi } from "vitest";

import { api, ApiError, isUnauthorized } from "@/lib/api";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("api client", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("sends credentials and JSON to the same-origin proxy", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ id: "u1" }));
    const password = crypto.randomUUID();
    await api.login("a@b.c", password);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/auth/login");
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");
    expect(JSON.parse(init.body)).toEqual({ email: "a@b.c", password });
  });

  it("encodes ids and statuses in the task update path", async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));
    await api.updateTask("a/b", "in_progress");
    expect(fetchMock.mock.calls[0][0]).toBe("/api/tasks/a%2Fb/status?status=in_progress");
    expect(fetchMock.mock.calls[0][1].method).toBe("PATCH");
  });

  it("surfaces the backend detail message with the status code", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ detail: "Sai mật khẩu" }, 401));
    const error = await api.me().catch((caught) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.message).toBe("Sai mật khẩu");
    expect(isUnauthorized(error)).toBe(true);
  });

  it("uses a generic message when the error body is not JSON", async () => {
    fetchMock.mockResolvedValue(new Response("oops", { status: 502 }));
    await expect(api.dashboard()).rejects.toMatchObject({ status: 502, message: "API Orbit trả về lỗi 502" });
  });

  it("reports network failures as status 0", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(api.tasks()).rejects.toMatchObject({ status: 0 });
  });

  it("returns undefined for empty 204 responses", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(api.logout()).resolves.toBeUndefined();
  });

  it("refers to stored proposals by id", async () => {
    fetchMock.mockImplementation(async () => jsonResponse({ status: "ok", message: "ok" }));
    await api.rejectApproval("a1");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ approval_id: "a1", reason: "" });
    await api.executeApproval("a1", { priority: "low" });
    expect(fetchMock.mock.calls[1][0]).toContain("/approvals/execute");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ approval_id: "a1", changes: { priority: "low" } });
  });

  it("posts a password change", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await api.changePassword("old-password", "new-password-123");
    expect(fetchMock.mock.calls[0][0]).toContain("/auth/password");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ current_password: "old-password", new_password: "new-password-123" });
  });
});
