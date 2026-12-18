import { describe, expect, it } from "vitest";

import { buildTargetUrl, forwardRequestHeaders, forwardResponseHeaders } from "@/lib/proxy";

describe("buildTargetUrl", () => {
  it("maps segments under /api on the backend", () => {
    expect(buildTargetUrl(["tasks", "t-1", "status"], "?status=done", "http://backend:8000")?.toString()).toBe(
      "http://backend:8000/api/tasks/t-1/status?status=done",
    );
  });

  it.each([[[]], [[".."]], [["."]], [["a", ""]], [["a/b"]], [["a\\b"]]])("rejects unsafe path %j", (segments) => {
    expect(buildTargetUrl(segments, "", "http://backend:8000")).toBeNull();
  });

  it("encodes special characters instead of letting them change the path", () => {
    expect(buildTargetUrl(["customers", "a?b#c"], "", "http://backend:8000")?.pathname).toBe("/api/customers/a%3Fb%23c");
  });
});

describe("header forwarding", () => {
  it("drops hop-by-hop and length headers on the request", () => {
    const headers = forwardRequestHeaders(
      new Headers({
        host: "web",
        connection: "keep-alive",
        "content-length": "5",
        cookie: "orbit_session=x",
        "content-type": "application/json",
      }),
    );
    expect([...headers.keys()].sort()).toEqual(["content-type", "cookie"]);
  });

  it("drops encoding headers on the response but keeps cookies", () => {
    const headers = forwardResponseHeaders(
      new Headers({ "content-encoding": "gzip", "content-length": "10", "transfer-encoding": "chunked", "set-cookie": "a=b" }),
    );
    expect(headers.get("content-encoding")).toBeNull();
    expect(headers.get("set-cookie")).toBe("a=b");
  });
});
