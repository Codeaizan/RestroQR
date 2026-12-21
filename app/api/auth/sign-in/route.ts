import { hasAppOrigin } from "@/lib/request-origin";
import { normalizeStaffUsername, staffAccountEmail } from "@/lib/staff-identity";
import { readService } from "@/lib/store";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { createStaffSession } from "@/lib/supabase-session";

export const runtime = "nodejs";
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  if (!hasAppOrigin(request)) return json({ error: "Invalid request origin." }, 403);
  if (!supabaseAdmin) return json({ error: "Staff sign-in is not configured." }, 503);

  const body = await request.json().catch(() => null);
  const username = normalizeStaffUsername(body?.username);
  const password = typeof body?.password === "string" ? body.password : "";
  if (!username || !password || password.length > 128) return json({ error: "Enter a valid username and password." }, 400);

  const client = await createStaffSession();
  if (!client) return json({ error: "Staff sign-in is not configured." }, 503);

  const { data, error } = await client.auth.signInWithPassword({ email: staffAccountEmail(username), password });
  if (error || !data.user) return json({ error: "Check your username and password." }, error?.status === 429 ? 429 : 401);

  try {
    const service = await readService();
    const userId = data.user.id;
    const staff = service.staff.find((member) => member.authUserId === userId && member.username === username && member.active);
    if (staff) return json({ role: staff.role });
  } catch {
    await client.auth.signOut({ scope: "local" });
    return json({ error: "The restaurant service is temporarily unavailable." }, 503);
  }
  await client.auth.signOut({ scope: "local" });
  return json({ error: "This account has no active restaurant access." }, 403);
}
