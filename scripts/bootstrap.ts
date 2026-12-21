import { randomUUID } from "node:crypto";
import { auth, authPool, provisionAccount } from "../lib/auth.ts";
import { normalizeStaffUsername, staffAccountEmail } from "../lib/staff-identity.ts";
import { mutate, pool } from "../lib/store.ts";

const username = normalizeStaffUsername(process.env.RESTRO_MANAGER_USERNAME);
const legacyEmail = process.env.RESTRO_MANAGER_EMAIL?.trim().toLowerCase();
const password = process.env.RESTRO_MANAGER_PASSWORD;
if (!auth || !pool || !username || !password || password.length < 12 || password.length > 128) {
  throw new Error("Configure PostgreSQL, Better Auth, RESTRO_MANAGER_USERNAME, and a 12–128 character manager password.");
}
try {
  const email = legacyEmail || staffAccountEmail(username);
  await mutate(async (state) => {
    const existing = state.staff.find((member) => member.email === email);
    if (state.staff.some((member) => member.email !== email && member.username === username)) throw new Error("This manager username is already assigned.");
    if (existing && (existing.role !== "counter" || !existing.manager || !existing.active || (existing.username && existing.username !== username))) throw new Error("This sign-in belongs to a different or inactive staff account.");
    await provisionAccount({ email, name: existing?.name ?? "Restaurant Manager", password, username });
    if (existing) existing.username = username;
    else state.staff.push({ id: randomUUID(), email, username, name: "Restaurant Manager", role: "counter", manager: true, active: true });
  });
  console.log("Manager account is ready. Sign in from /staff/sign-in.");
} finally { await Promise.all([pool.end(), authPool?.end()]); }
