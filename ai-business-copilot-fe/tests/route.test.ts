import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GET, POST } from "@/app/api/[...path]/route";

const context = (path: string[]) => ({ params: Promise.resolve({ path }) });

describe("API proxy route", () => {
  beforeEach(() => vi.stubEnv("BACKEND_INTERNAL_URL", "http://backend:8000"));

  it("forwards the request to the backend", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"ok":true}', { status: 201, headers: { "set-cookie": "orbit_session=x" } }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(
      new NextRequest("http://web/api/customers?x=1", { method: "POST", body: '{"a":1}', headers: { cookie: "c=1" } }),
      context(["customers"]),
    );
    const [target, init] = fetchMock.mock.calls[0];
    expect(target.toString()).toBe("http://backend:8000/api/customers?x=1");
    expect(init.method).toBe("POST");
    expect(new TextDecoder().decode(init.body)).toBe('{"a":1}');
    expect(init.headers.get("cookie")).toBe("c=1");
    expect(response.status).toBe(201);
    expect(response.headers.get("set-cookie")).toBe("orbit_session=x");
  });

  it("rejects unsafe paths without calling the backend", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await GET(new NextRequest("http://web/api/x"), context([".."]));
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 502 when the backend is down", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    const response = await GET(new NextRequest("http://web/api/health"), context(["health"]));
    expect(response.status).toBe(502);
  });

  it("answers 504 when the backend times out", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("timeout", "TimeoutError")));
    const response = await GET(new NextRequest("http://web/api/copilot"), context(["copilot"]));
    expect(response.status).toBe(504);
  });
});
