export function hasAppOrigin(request: Request, demo = false) {
  const origin = request.headers.get("origin");
  if (!origin) return true;

  const configured = !demo && process.env.NODE_ENV === "production" ? process.env.APP_URL : undefined;
  const url = new URL(request.url);
  const host = request.headers.get("host");
  const expected = configured ? new URL(configured).origin : host ? url.protocol + "//" + host : url.origin;
  return origin === expected;
}
