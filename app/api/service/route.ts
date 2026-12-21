import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { hasAppOrigin } from "@/lib/request-origin";
import { RevisionConflictError } from "@/lib/revisions";
import { normalizeStaffUsername } from "@/lib/staff-identity";
import { completeStaffProvisioning, provisionStaffAccount } from "@/lib/staff-provisioning";
import { demo, mutate, readService, type StoredService } from "@/lib/store";
import { createStaffSession } from "@/lib/supabase-session";
import { activeVisit, apply, ordersAt, paidAt, paymentsAt, ServiceError, totalAt, visitLabel, type Actor, type Command, type Staff, type Visit } from "@/lib/service";

export const runtime = "nodejs";
const guestCookie = "restroqr_guest";
const staffCookie = "restroqr_demo_role";
const demoRoles = {
  manager: { id: "demo-manager", name: "Asha Sharma", role: "counter", manager: true },
  counter: { id: "demo-counter", name: "Dev Singh", role: "counter" },
  waiter: { id: "demo-waiter", name: "Maya Singh", role: "waiter" },
  kitchen: { id: "demo-kitchen", name: "Arjun Rao", role: "kitchen" },
} satisfies Record<string, Actor>;
const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };
const joinLimits = new Map<string, { count: number; until: number }>();

async function staffActor(request: NextRequest, service: StoredService): Promise<Actor | undefined> {
  if (demo) {
    const role = request.cookies.get(staffCookie)?.value;
    if (role && Object.hasOwn(demoRoles, role)) return demoRoles[role as keyof typeof demoRoles];
    return undefined;
  }
  const client = await createStaffSession();
  if (!client) return undefined;
  const { data } = await client.auth.getUser();
  if (!data.user) return undefined;
  const userId = data.user.id;
  const member = service.staff.find((item) => item.authUserId === userId && item.active);
  return member ? { id: member.id, name: member.name, role: member.role, manager: member.manager } : undefined;
}

function currentActor(state: StoredService, identity: Actor) {
  if (demo || identity.role === "guest") return identity;
  const staff = state.staff.find((entry) => entry.id === identity.id && entry.active);
  if (!staff) throw new ServiceError("This account no longer has access.", 403);
  return { id: staff.id, name: staff.name, role: staff.role, manager: staff.manager };
}

function managerActor(state: StoredService, identity: Actor) {
  const actor = currentActor(state, identity);
  if (actor.role !== "counter" || !actor.manager) throw new ServiceError("Manager access is required.", 403);
  return actor;
}

type StaffInput = { id?: unknown; name?: unknown; username?: unknown; role?: unknown; manager?: unknown; active?: unknown };

function publicStaff({ authUserId, ...staff }: Staff) {
  return staff;
}

async function saveStaff(identity: Actor, input: StaffInput | undefined, password: unknown) {
  const name = typeof input?.name === "string" ? input.name.trim() : "";
  const role = input?.role;
  if (!name || (role !== "counter" && role !== "waiter" && role !== "kitchen")) throw new ServiceError("Enter a display name and staff role.", 400);
  const requestedUsername = normalizeStaffUsername(input?.username);
  if (!requestedUsername) throw new ServiceError("Use 3–30 letters, numbers, periods, or underscores for the username.", 400);
  const enabled = input?.active === true;
  const reserved = await mutate((state) => {
    const actor = managerActor(state, identity);
    const existing = input?.id ? state.staff.find((member) => member.id === input.id) : undefined;
    if (input?.id && !existing) throw new ServiceError("Staff account not found.", 404);
    const pending = !existing && state.staff.find((member) => member.username === requestedUsername && member.provisioning);
    const current = existing || pending || undefined;
    const provision = !demo && (!current || current.provisioning === true);
    if (provision && (typeof password !== "string" || password.length < 12 || password.length > 128)) {
      throw new ServiceError("Set an initial password of 12–128 characters.", 400);
    }
    const staff: Staff = {
      id: current?.id ?? randomUUID(),
      username: requestedUsername,
      name,
      role,
      manager: input?.manager === true,
      active: provision ? false : enabled,
      provisioning: provision,
    };
    return apply(state, actor, { action: "staff", staff }) as Staff;
  });
  if (!reserved.provisioning) return publicStaff(reserved);

  // The Auth request stays outside the revision retry loop.
  const id = await provisionStaffAccount(reserved, password as string);
  const saved = await mutate((state) => {
    managerActor(state, identity);
    return completeStaffProvisioning(state, reserved.id, id, enabled);
  });
  return publicStaff(saved);
}

function guestMember(request: NextRequest, service: StoredService) {
  const token = request.cookies.get(guestCookie)?.value;
  return token ? service.members?.find((entry) => entry.token === token) : undefined;
}
function guestActor(request: NextRequest, service: StoredService): Actor | undefined {
  const member = guestMember(request, service);
  return member ? { id: member.id, name: "Guest", role: "guest", visitId: member.visitId } : undefined;
}
function receipt(service: StoredService, visit: Visit) {
  const payment = paymentsAt(service, visit.id).find((entry) => entry.status === "Applied");
  const details = visit.receiptProfile ?? service.profile;
  return payment && {
    number: "TH-" + visit.id.slice(0, 8).toUpperCase(),
    restaurant: details.name,
    address: details.address,
    contact: details.contact,
    footer: details.footer,
    label: visit.receiptProfile?.tableLabel ?? visitLabel(service, visit),
    paidAt: payment.confirmed ?? payment.created,
    method: payment.method,
    reference: payment.reference.slice(-4),
    total: totalAt(service, visit),
    discount: visit.discount,
    orders: ordersAt(service, visit.id).map((order) => ({ id: order.id, lines: order.lines.filter((line) => line.status !== "Voided") })),
  };
}
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: NextRequest) {
  try {
    const service = await readService();
    const mode = request.nextUrl.searchParams.get("mode");
    if (mode === "receipt") {
      const token = request.nextUrl.searchParams.get("token");
      const visit = service.visits.find((item) => item.receiptToken === token && (item.receiptExpires ?? 0) > Date.now());
      return visit ? json({ receipt: receipt(service, visit) }) : json({ error: "This receipt link has expired. Ask the Counter for a copy." }, 404);
    }
    if (mode === "staff-receipt") {
      const actor = await staffActor(request, service);
      if (actor?.role !== "counter") return json({ error: "Counter access is required." }, 403);
      const visit = service.visits.find((item) => item.id === request.nextUrl.searchParams.get("visit"));
      return visit && paidAt(service, visit.id) ? json({ receipt: receipt(service, visit) }) : json({ error: "No paid receipt was found." }, 404);
    }
    if (mode === "guest") {
      const table = request.nextUrl.searchParams.get("table") ?? "";
      const location = service.tables.find((item) => item.id === table && !item.retired);
      if (!location) return json({ error: "This table QR is no longer available. Ask your waiter for help." }, 404);
      const signed = guestMember(request, service);
      const own = signed && service.visits.find((entry) => entry.id === signed.visitId && (signed.tableId === table || entry.tables.includes(table)));
      const visit = own && ["Open", "Locked"].includes(own.phase) ? own : undefined;
      const previous = own && !visit && paidAt(service, own.id) ? own : undefined;
      const base = { profile: { name: service.profile.name, description: service.profile.description, location: service.profile.location }, label: location.label, table, menu: [], joined: false, canJoin: Boolean(activeVisit(service, table)), receiptToken: previous && (previous.receiptExpires ?? 0) > Date.now() ? previous.receiptToken : undefined };
      if (!visit) return json(base);
      const paid = paidAt(service, visit.id);
      return json({
        ...base, joined: true, featuredItemId: service.profile.featuredItemId,
        menu: service.menu.filter((item) => !item.archived).map((item) => ({ ...item, stock: item.stock === null ? null : Math.min(1, item.stock) })),
        label: visitLabel(service, visit), visit: { id: visit.id, phase: visit.phase, discount: visit.discount, total: totalAt(service, visit) },
        orders: ordersAt(service, visit.id).map(({ creator, key, signature, ...order }) => order),
        requests: service.requests.filter((item) => item.visitId === visit.id),
        payments: paymentsAt(service, visit.id).map(({ id, method, amount, status }) => ({ id, method, amount, status })),
        paid, merchant: service.profile.upiId ? { name: service.profile.merchantName, id: service.profile.upiId } : null,
        receiptToken: paid ? visit.receiptToken : undefined,
      });
    }
    const actor = await staffActor(request, service);
    if (!actor) return json({ actor: null, demo, profile: { name: service.profile.name } });
    const counter = actor.role === "counter";
    const kitchen = actor.role === "kitchen";
    const menu = kitchen ? service.menu.filter((item) => item.stock === null) : service.menu;
    return json({ actor, demo, state: {
      profile: counter ? service.profile : { name: service.profile.name },
      tables: service.tables,
      visits: service.visits.map((visit) => ({
        ...visit, code: !kitchen && (visit.phase === "Open" || visit.phase === "Locked") ? visit.code : "", receiptToken: "",
        ...(kitchen ? { finalized: undefined, total: undefined, discount: 0 } : {}),
      })),
      orders: service.orders.map(({ key, signature, ...order }) => order),
      menu, drafts: actor.manager ? service.drafts : {},
      requests: kitchen ? [] : service.requests,
      payments: counter ? service.payments : kitchen ? [] : service.payments.map(({ reference, refundReference, ...payment }) => ({ ...payment, reference: "" })),
      moves: kitchen ? [] : service.moves,
      audit: counter ? service.audit : [],
      staff: actor.manager ? service.staff.map(publicStaff) : [],
      spare: kitchen ? 0 : service.spare,
    } });
  } catch (error) { return failure(error); }
}

function failure(error: unknown) {
  if (error instanceof ServiceError) return json({ error: error.message }, error.status);
  if (error instanceof RevisionConflictError) return json({ error: error.message }, 409);
  if (error instanceof SyntaxError || error instanceof TypeError) return json({ error: "The submitted data is invalid. Review the fields and try again." }, 400);
  console.error(error);
  return json({ error: "The restaurant service is temporarily unavailable. Please try again." }, 503);
}
export async function POST(request: NextRequest) {
  try {
    if (!hasAppOrigin(request, demo)) return json({ error: "Invalid request origin." }, 403);
    const payload = await request.json();
    if (!payload || typeof payload !== "object" || typeof payload.action !== "string") return json({ error: "Select an action." }, 400);
    if (payload.action === "demoSignIn" && demo && typeof payload.role === "string" && Object.hasOwn(demoRoles, payload.role)) {
      const result = json({ actor: demoRoles[payload.role as keyof typeof demoRoles] });
      result.cookies.set(staffCookie, payload.role, cookieOptions);
      return result;
    }
    if (payload.action === "demoSignOut" && demo) {
      const result = json({ ok: true });
      result.cookies.delete(staffCookie);
      return result;
    }
    if (payload.action === "join") {
      const table = String(payload.table ?? "").slice(0, 20);
      const code = String(payload.code ?? "");
      if (!/^\d{6}$/.test(code)) return json({ error: "Enter the six-digit code from your waiter." }, 400);
      const key = table + ":" + (request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local");
      const now = Date.now();
      if (joinLimits.size > 1000) for (const [tag, limit] of joinLimits) if (limit.until < now) joinLimits.delete(tag);
      const old = joinLimits.get(key);
      const limit = old && old.until > now ? old : { count: 0, until: now + 60_000 };
      if (++limit.count > 10) return json({ error: "Too many attempts. Ask your waiter for help." }, 429);
      joinLimits.set(key, limit);
      const member = await mutate((state) => {
        const visit = activeVisit(state, table);
        if (!visit || visit.code !== code) throw new ServiceError("That code didn’t work. Ask your waiter for the code for this visit.", 403);
        const existing = state.members?.find((entry) => entry.token === request.cookies.get(guestCookie)?.value && entry.visitId === visit.id);
        if (existing) return existing;
        const created = { token: randomUUID(), id: randomUUID(), visitId: visit.id, tableId: table };
        (state.members ??= []).push(created);
        return created;
      });
      joinLimits.delete(key);
      const result = json({ joined: true });
      result.cookies.set(guestCookie, member.token, { ...cookieOptions, maxAge: 60 * 60 * 24 });
      return result;
    }
    const current = await readService();
    const identity = payload.scope === "guest" ? guestActor(request, current) : await staffActor(request, current);
    if (!identity) return json({ error: "Sign in or join your table to continue." }, 401);
    const data = payload.action === "staff"
      ? await saveStaff(identity, payload.staff, payload.password)
      : await mutate((state) => apply(state, currentActor(state, identity), payload as Command));
    return json({ data });
  } catch (error) { return failure(error); }
}
