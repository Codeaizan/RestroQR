import { auth } from "@/lib/auth";

export const runtime = "nodejs";

function handle(request: Request) {
  const action = new URL(request.url).pathname.toLowerCase().replace(/\/$/, "").replace(/^\/api\/auth\//, "");
  if (!["sign-in/username", "sign-in/email", "sign-out", "get-session"].includes(action)) {
    return Response.json({ error: "This sign-in action is unavailable." }, { status: 404 });
  }
  if (!auth) return Response.json({ error: "Staff sign-in is not configured." }, { status: 503 });
  return auth.handler(request);
}

export { handle as GET, handle as POST };
