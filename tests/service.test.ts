import test from "node:test";
import assert from "node:assert/strict";
import { commitAgainstRevision, RevisionConflictError, type Version } from "../lib/revisions.ts";
import { apply, initialService, paidAt, totalAt, type Actor, type Line, type Order, type Payment, type Visit } from "../lib/service.ts";
import { normalizeStaffUsername } from "../lib/staff-identity.ts";
import { completeStaffProvisioning } from "../lib/staff-provisioning.ts";

const counter: Actor = { id: "dev", name: "Dev", role: "counter" };
const manager: Actor = { id: "asha", name: "Asha", role: "counter", manager: true };
const waiter: Actor = { id: "maya", name: "Maya", role: "waiter" };
const kitchen: Actor = { id: "arjun", name: "Arjun", role: "kitchen" };
const guest = (visitId: string): Actor => ({ id: "g1", name: "Guest", role: "guest", visitId });
const cola = { itemId: "cola", quantity: 1, expectedPrice: 8000 };

test("concurrent changes to a new store retry without losing an update", async () => {
  let saved: Version<string[]> = { revision: null, state: [] };
  let writes = 0;
  const store = {
    read: async () => saved,
    write: async (revision: string | null, state: string[]) => {
      writes++;
      if (saved.revision !== revision) return false;
      saved = { revision: String(writes), state };
      return true;
    },
  };
  await Promise.all([
    commitAgainstRevision(store, (state) => state.push("first")),
    commitAgainstRevision(store, (state) => state.push("second")),
  ]);
  assert.deepEqual(saved.state, ["first", "second"]);
  assert.equal(writes, 3);
  await assert.rejects(
    commitAgainstRevision({ ...store, write: async () => false }, (state) => state.pop(), 2),
    RevisionConflictError,
  );
  assert.deepEqual(saved.state, ["first", "second"]);
});

test("staff access remains inactive until a unique Auth identity is linked", () => {
  const state = initialService();
  const staff = { id: "maya", username: "maya", name: "Maya", role: "waiter" as const, manager: false, active: false, provisioning: true };
  apply(state, manager, { action: "staff", staff });
  apply(state, manager, { action: "staff", staff: { ...staff, id: "second", username: "second" } });
  assert.equal(state.staff[0].active, false);
  assert.equal(completeStaffProvisioning(state, "maya", "auth-1", true).active, true);
  assert.equal(completeStaffProvisioning(state, "maya", "auth-1", false).active, true);
  assert.throws(() => completeStaffProvisioning(state, "second", "auth-1", true), /already linked/);
  assert.throws(() => completeStaffProvisioning(state, "maya", "auth-2", true), /changed/);
});

test("only a Counter manager can create staff and usernames remain unique and fixed", () => {
  const state = initialService();
  const username = normalizeStaffUsername(" Maya.Singh ")!;
  assert.equal(username, "maya.singh");
  const staff = { id: "maya", username, name: "Maya", role: "waiter" as const, manager: true, active: true };
  assert.throws(() => apply(state, counter, { action: "staff", staff }), /permission/);
  apply(state, manager, { action: "staff", staff });
  assert.equal(state.staff[0].manager, false);
  assert.throws(() => apply(state, manager, { action: "staff", staff: { ...staff, id: "another", username: "MAYA.SINGH" } }), /already in use/);
  assert.throws(() => apply(state, manager, { action: "staff", staff: { ...staff, username: "different" } }), /fixed/);
});

test("joined seating uses live chair counts and reserves both tables", () => {
  const state = initialService();
  assert.throws(() => apply(state, waiter, { action: "seat", tables: ["12", "13"], party: 9 }), /enough live seats/);
  const move = apply(state, waiter, { action: "moveChairs", from: "14", to: "12", count: 2 }) as { id: string };
  const visit = apply(state, manager, { action: "seat", tables: ["12", "13"], party: 9 }) as Visit;
  assert.deepEqual(visit.tables, ["12", "13"]);
  assert.equal(state.tables.find((table) => table.id === "14")?.liveSeats, 2);
  assert.throws(() => apply(state, waiter, { action: "seat", tables: ["13", "15"], party: 2 }), /no longer available/);
  assert.throws(() => apply(state, waiter, { action: "returnChairs", moveId: move.id }), /too few seats/);
});

test("different visits cannot order against each other and submission retries do not consume stock twice", () => {
  const state = initialService();
  const one = apply(state, waiter, { action: "seat", tables: ["12"], party: 2 }) as Visit;
  const two = apply(state, waiter, { action: "seat", tables: ["15"], party: 2 }) as Visit;
  state.menu.find((item) => item.id === "cola")!.stock = 1;
  const order = { action: "order" as const, visitId: one.id, key: "accepted-order-1", lines: [cola] };
  assert.throws(() => apply(state, guest(two.id), order), /permission/);
  const first = apply(state, guest(one.id), order) as Order;
  assert.equal((apply(state, guest(one.id), order) as Order).id, first.id);
  assert.equal(state.orders.length, 1);
  assert.equal(state.menu.find((item) => item.id === "cola")?.stock, 0);
  assert.throws(() => apply(state, waiter, { ...order, key: "second-order-key", visitId: two.id }), /sold out/);
});

test("configured choices, separate notes and item progression survive a price edit", () => {
  const state = initialService();
  const visit = apply(state, waiter, { action: "seat", tables: ["12"], party: 2 }) as Visit;
  const line = { itemId: "paneer", size: "Full", choice: "Mild", extras: ["Extra mint dip"], expectedPrice: 38000, quantity: 1 };
  const order = apply(state, waiter, { action: "order", visitId: visit.id, key: "notes-order-123", lines: [{ ...line, note: "No onions" }, { ...line, note: "Dip on the side" }] }) as Order;
  const [first, second] = order.lines;
  assert.notEqual(first.id, second.id);
  assert.equal(first.note, "No onions");
  assert.throws(() => apply(state, kitchen, { action: "advance", orderId: order.id, lineId: first.id, status: "Ready" }), /changed/);
  apply(state, kitchen, { action: "advance", orderId: order.id, lineId: first.id, status: "Preparing" });
  apply(state, kitchen, { action: "advance", orderId: order.id, lineId: first.id, status: "Ready" });
  apply(state, waiter, { action: "advance", orderId: order.id, lineId: first.id, status: "Served" });
  assert.equal(second.status, "New");
  const dish = state.menu.find((item) => item.id === "paneer")!;
  apply(state, manager, { action: "draft", item: { ...dish, sizes: [{ name: "Full", price: 36000 }] } });
  apply(state, manager, { action: "publish", itemId: dish.id });
  assert.equal(totalAt(state, visit), 76000);
  assert.throws(() => apply(state, waiter, { action: "order", visitId: visit.id, key: "changed-price-123", lines: [line] }), /new price/);
});

function finalized() {
  const state = initialService();
  const visit = apply(state, waiter, { action: "seat", tables: ["12"], party: 2 }) as Visit;
  const order = apply(state, waiter, { action: "order", visitId: visit.id, key: "checkout-order-123", lines: [cola] }) as Order;
  const line = order.lines[0] as Line;
  apply(state, waiter, { action: "advance", orderId: order.id, lineId: line.id, status: "Served" });
  assert.throws(() => apply(state, waiter, { action: "finalize", visitId: visit.id, expectedTotal: 9000 }), /bill changed/);
  apply(state, waiter, { action: "finalize", visitId: visit.id, expectedTotal: 8000 });
  return { state, visit };
}

test("a table receives its next join code only after settlement and cleaning", () => {
  const { state, visit } = finalized();
  const seat = { action: "seat" as const, tables: ["12"], party: 2 };
  const clean = { action: "tableStatus" as const, tableId: "12", status: "Available" as const };
  assert.throws(() => apply(state, waiter, seat), /no longer available/);
  assert.throws(() => apply(state, waiter, clean), /active visit/);
  apply(state, counter, { action: "confirmPayment", visitId: visit.id, method: "Cash", reference: "cash-code-test", amount: 8000 });
  assert.throws(() => apply(state, waiter, seat), /no longer available/);
  apply(state, counter, { action: "close", visitId: visit.id });
  assert.throws(() => apply(state, waiter, seat), /no longer available/);
  apply(state, waiter, clean);
  assert.notEqual((apply(state, waiter, seat) as Visit).code, visit.code);
});

test("pending UPI, successful replacement and late duplicate stay separate", () => {
  const { state, visit } = finalized();
  assert.throws(() => apply(state, waiter, { action: "order", visitId: visit.id, key: "new-after-lock-1", lines: [cola] }), /Ordering is closed/);
  const original = apply(state, counter, { action: "startPayment", visitId: visit.id, method: "UPI" }) as Payment;
  assert.throws(() => apply(state, waiter, { action: "confirmPayment", visitId: visit.id, method: "UPI", reference: "1", amount: 8000 }), /permission/);
  apply(state, counter, { action: "confirmPayment", visitId: visit.id, method: "Cash", reference: "cash-8", amount: 8000 });
  apply(state, counter, { action: "close", visitId: visit.id });
  const command = { action: "confirmPayment" as const, visitId: visit.id, method: "UPI" as const, reference: "upi-8", amount: 8000, attemptId: original.id };
  assert.equal((apply(state, counter, command) as Payment).status, "Excess");
  assert.equal((apply(state, counter, command) as Payment).id, original.id);
  assert.throws(() => apply(state, counter, { action: "refund", paymentId: original.id, method: "UPI", reference: "r1" }), /permission/);
  const refund = { action: "refund" as const, paymentId: original.id, method: "UPI", reference: "r1" };
  apply(state, manager, refund);
  apply(state, manager, refund);
  assert.equal(state.audit.filter((item) => item.action === "Refund").length, 1);
  assert.equal(state.payments.filter((item) => item.status === "Applied").length, 1);
});

test("manager release and late payment leave a new party's table and bill intact", () => {
  const { state, visit } = finalized();
  const original = apply(state, counter, { action: "startPayment", visitId: visit.id, method: "UPI" }) as Payment;
  const release = { action: "release" as const, visitId: visit.id, departed: true, owner: "Dev", reason: "Party left with UPI pending" };
  assert.throws(() => apply(state, counter, release), /permission/);
  apply(state, manager, release);
  assert.equal(visit.phase, "Released pending");
  assert.equal(paidAt(state, visit.id), false);
  assert.throws(() => apply(state, waiter, { action: "seat", tables: ["12"], party: 2 }), /no longer available/);
  apply(state, waiter, { action: "tableStatus", tableId: "12", status: "Available" });
  const next = apply(state, waiter, { action: "seat", tables: ["12"], party: 2 }) as Visit;
  apply(state, counter, { action: "confirmPayment", visitId: visit.id, attemptId: original.id, method: "UPI", reference: "late-upt-1", amount: 8000 });
  assert.equal(visit.phase, "Closed");
  assert.equal(next.phase, "Open");
  assert.equal(state.tables.find((item) => item.id === "12")?.status, "Occupied");
  assert.equal(totalAt(state, next), 0);
});
