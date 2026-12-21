import { randomUUID } from "node:crypto";
import type { Staff } from "../lib/service.ts";
import { normalizeStaffUsername } from "../lib/staff-identity.ts";
import { completeStaffProvisioning, provisionStaffAccount } from "../lib/staff-provisioning.ts";
import { mutate } from "../lib/store.ts";
import { publishableKey, supabaseAdmin } from "../lib/supabase-admin.ts";

const username = normalizeStaffUsername(process.env.RESTRO_MANAGER_USERNAME);
const password = process.env.RESTRO_MANAGER_PASSWORD;
if (!supabaseAdmin || !publishableKey || !username || !password || password.length < 12 || password.length > 128) {
  throw new Error("Configure the Supabase keys, RESTRO_MANAGER_USERNAME, and a 12–128 character manager password.");
}

const manager = await mutate((state) => {
  const existing = state.staff.find((staff) => staff.username === username);
  if (existing?.role === "counter" && existing.manager && (existing.active || (state.staff.length === 1 && existing.provisioning))) return existing;
  if (state.staff.length) throw new Error("Staff setup has already started. Use the original manager account.");

  const staff: Staff = { id: randomUUID(), username, name: "Restaurant Manager", role: "counter", manager: true, active: false, provisioning: true };
  state.staff.push(staff);
  return staff;
});

if (manager.provisioning) {
  const authUserId = await provisionStaffAccount(manager, password);
  await mutate((state) => completeStaffProvisioning(state, manager.id, authUserId, true));
  console.log("Manager account is ready. Sign in from /staff/sign-in.");
} else {
  console.log("The manager account already exists. Use its current password to sign in from /staff/sign-in.");
}
