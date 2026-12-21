import { betterAuth } from "better-auth";
import { username } from "better-auth/plugins";
import { Pool } from "pg";
import { normalizeStaffUsername } from "./staff-identity.ts";

// Provisioning may run while a service transaction holds the restaurant row lock.
export const authPool = process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET && process.env.BETTER_AUTH_URL
  ? new Pool({ connectionString: process.env.DATABASE_URL, max: 4 })
  : null;

export const auth = authPool ? betterAuth({
  database: authPool,
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  emailAndPassword: { enabled: true, autoSignIn: false, minPasswordLength: 12 },
  plugins: [username({ displayUsername: false, immutableUsername: true, usernameValidator: (value) => Boolean(normalizeStaffUsername(value)) })],
}) : null;

export async function provisionAccount(input: { email: string; name: string; password: string; username: string }) {
  if (!auth || !authPool) throw new Error("Staff authentication is not configured.");
  const existing = await authPool.query<{ username: string | null }>('select username from "user" where email = $1', [input.email]);
  const legacy = existing.rows[0];
  if (legacy) {
    if (legacy.username === input.username) return;
    if (legacy.username) throw new Error("This staff account already has a username.");
    const updated = await authPool.query('update "user" set username = $1, "updatedAt" = now() where email = $2 and username is null', [input.username, input.email]);
    if (!updated.rowCount) throw new Error("The staff account changed. Try again.");
    return;
  }
  await auth.api.signUpEmail({ body: input });
}
