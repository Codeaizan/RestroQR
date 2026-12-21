import { hasAppOrigin } from "@/lib/request-origin";
import { createStaffSession } from "@/lib/supabase-session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!hasAppOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  const client = await createStaffSession();
  if (client) await client.auth.signOut({ scope: "local" });
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
