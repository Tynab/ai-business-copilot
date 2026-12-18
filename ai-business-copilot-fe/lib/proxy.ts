// Headers that describe a single hop and must not be copied between connections.
const HOP_BY_HOP = [
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
];
const CLIENT_FORWARDING = ["forwarded", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-real-ip"];

/** Build the backend URL for a proxied path, refusing anything that could escape /api. */
export function buildTargetUrl(segments: string[], search: string, backend: string): URL | null {
  if (!segments.length) return null;
  const unsafe = segments.some((segment) => !segment || segment === "." || segment === ".." || /[\\/]/.test(segment));
  if (unsafe) return null;
  const target = new URL(`/api/${segments.map(encodeURIComponent).join("/")}`, backend);
  target.search = search;
  return target;
}

export function forwardRequestHeaders(source: Headers): Headers {
  const headers = new Headers(source);
  // Forwarding headers from the browser cannot be trusted, so they never reach the backend.
  for (const name of [...HOP_BY_HOP, ...CLIENT_FORWARDING, "host", "content-length"]) headers.delete(name);
  return headers;
}

/**
 * fetch() already decoded the body, so the upstream length/encoding headers no
 * longer describe what we send back and would corrupt the response.
 */
export function forwardResponseHeaders(source: Headers): Headers {
  const headers = new Headers(source);
  for (const name of [...HOP_BY_HOP, "content-encoding", "content-length"]) headers.delete(name);
  return headers;
}
