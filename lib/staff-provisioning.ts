import { createPasswordClient, supabaseAdmin } from "./supabase-admin.ts";
import { ServiceError, type Service, type Staff } from "./service.ts";
import { staffAccountEmail } from "./staff-identity.ts";

export async function provisionStaffAccount(staff: Staff, password: string): Promise<string> {
  if (!supabaseAdmin) throw new ServiceError("Supabase Auth is not configured.", 503);

  const email = staffAccountEmail(staff.username);
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { restroqrStaffId: staff.id },
    user_metadata: { display_name: staff.name },
  });
  if (!error && data.user) return data.user.id;

  if (error?.code === "email_exists" || error?.code === "user_already_exists") {
    // Recover an interrupted provisioning attempt only for the same reserved account.
    const client = createPasswordClient();
    const existing = await client.auth.signInWithPassword({ email, password });
    if (existing.data.user?.app_metadata.restroqrStaffId === staff.id) {
      await client.auth.signOut({ scope: "local" });
      return existing.data.user.id;
    }
    throw new ServiceError("This username already has an Auth account. Confirm the original password before retrying.");
  }
  throw new ServiceError("Supabase could not create the staff login. Check the Auth settings and retry.", 503);
}

export function completeStaffProvisioning(state: Service, staffId: string, authUserId: string, active: boolean): Staff {
  const staff = state.staff.find((entry) => entry.id === staffId);
  if (!staff || (staff.authUserId && staff.authUserId !== authUserId)) throw new ServiceError("The staff account changed during setup.");
  if (!staff.provisioning && staff.authUserId === authUserId) return staff;
  if (!staff.provisioning || state.staff.some((entry) => entry.id !== staffId && entry.authUserId === authUserId)) {
    throw new ServiceError("The staff identity is already linked.");
  }
  staff.authUserId = authUserId;
  staff.provisioning = false;
  staff.active = active;
  return staff;
}
