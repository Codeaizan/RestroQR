import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { publishableKey, supabaseUrl } from "./supabase-admin";

export async function createStaffSession() {
  if (!supabaseUrl || !publishableKey) return null;
  const jar = await cookies();

  // The app reads sessions in Route Handlers, where refreshed cookies can be written.
  return createServerClient(supabaseUrl, publishableKey, {
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (changes) => {
        for (const { name, value, options } of changes) jar.set(name, value, options);
      },
    },
  });
}
