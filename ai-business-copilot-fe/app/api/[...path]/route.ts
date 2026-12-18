import { NextRequest, NextResponse } from "next/server";

import { buildTargetUrl, forwardRequestHeaders, forwardResponseHeaders } from "@/lib/proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;

type RouteContext = { params: Promise<{ path: string[] }> };

async function proxy(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  const backend = process.env.BACKEND_INTERNAL_URL ?? "http://localhost:8000";
  const target = buildTargetUrl(path, request.nextUrl.search, backend);
  if (!target) return NextResponse.json({ detail: "Đường dẫn API không hợp lệ." }, { status: 400 });

  try {
    const hasBody = !["GET", "HEAD"].includes(request.method);
    const response = await fetch(target, {
      method: request.method,
      headers: forwardRequestHeaders(request.headers),
      body: hasBody ? await request.arrayBuffer() : undefined,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(180_000),
    });

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: forwardResponseHeaders(response.headers),
    });
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError";
    return NextResponse.json(
      { detail: timedOut ? "Copilot xử lý quá thời gian cho phép." : "Không kết nối được tới FastAPI." },
      { status: timedOut ? 504 : 502 },
    );
  }
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
