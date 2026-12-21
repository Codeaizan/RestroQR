import { randomInt, randomUUID } from "node:crypto";
import { normalizeStaffUsername } from "./staff-identity.ts";
import { normalizeTableId } from "./table-identity.ts";
import { activeVisit, available, ordersAt, paidAt, paymentsAt, totalAt, visitLabel } from "./view-model.ts";

export { activeVisit, available, ordersAt, paidAt, paymentsAt, rawTotal, totalAt, visitLabel } from "./view-model.ts";

export type Role = "counter" | "kitchen" | "waiter" | "guest";
export type Actor = { id: string; name: string; role: Role; manager?: boolean; visitId?: string };
export type TableStatus = "Available" | "Occupied" | "Needs cleaning" | "Out of service";
export type Table = { id: string; label: string; section: string; seats: number; liveSeats: number; maximum: number; x: number; y: number; shape: "round" | "square" | "booth"; status: TableStatus; retired?: boolean };
export type MenuItem = { id: string; name: string; category: string; description: string; price: number; available: boolean; stock: number | null; station: string; image?: string; vegetarian?: boolean; sizes?: { name: string; price: number }[]; choices?: string[]; extras?: { name: string; price: number }[]; archived?: boolean };
export type LineInput = { itemId: string; quantity: number; note?: string; size?: string; choice?: string; extras?: string[]; expectedPrice: number };
export type LineStatus = "New" | "Preparing" | "Ready" | "Served" | "Voided";
export type Line = LineInput & { id: string; name: string; unitPrice: number; station: string; status: LineStatus; packaged: boolean };
export type Order = { id: string; visitId: string; creator: string; source: Role; key: string; signature: string; created: number; lines: Line[] };
export type PaymentMethod = "UPI" | "Card" | "Cash";
export type Payment = { id: string; visitId: string; method: PaymentMethod; amount: number; reference: string; status: "Pending" | "Failed" | "Applied" | "Excess" | "Refunded"; created: number; confirmed?: number; refunded?: number; refundReference?: string; refundMethod?: string };
export type Visit = { id: string; tables: string[]; party: number; waiter: string; code: string; phase: "Open" | "Locked" | "Closed" | "Released pending"; opened: number; closed?: number; finalized?: number; total?: number; discount: number; releaseOwner?: string; receiptToken: string; receiptExpires?: number; receiptProfile?: Pick<Profile, "name" | "address" | "contact" | "footer"> & { tableLabel: string } };
export type Request = { id: string; visitId: string; kind: "Help" | "Bill" | "Payment check"; status: "New" | "Acknowledged" | "Resolved"; created: number; owner?: string };
export type Move = { id: string; from: string; to: string; count: number; returned: boolean; created: number };
export type Profile = { name: string; location: string; description: string; upiId: string; merchantName: string; address: string; contact: string; footer: string; featuredItemId?: string };
export type Staff = { id: string; username: string; name: string; role: Exclude<Role, "guest">; manager: boolean; active: boolean; authUserId?: string; provisioning?: boolean };
export type Audit = { id: string; action: string; actor: string; detail: string; created: number; visitId?: string; amount?: number };
export type Service = { profile: Profile; tables: Table[]; menu: MenuItem[]; drafts: Record<string, MenuItem>; orders: Order[]; visits: Visit[]; requests: Request[]; payments: Payment[]; moves: Move[]; audit: Audit[]; staff: Staff[]; spare: number };
export class ServiceError extends Error {
  readonly status: number;
  constructor(message: string, status = 409) { super(message); this.status = status; }
}
const fail = (message: string, status?: number): never => { throw new ServiceError(message, status); };
function permitted(condition: unknown, message = "You do not have permission for this action."): asserts condition {
  if (!condition) fail(message, 403);
}
function valid(condition: unknown, message: string): asserts condition {
  if (!condition) fail(message);
}
const integer = (value: number, minimum: number, maximum: number) => Number.isSafeInteger(value) && value >= minimum && value <= maximum;
const clean = (value: string | undefined, limit = 160) => typeof value === "string" ? value.trim().slice(0, limit) : "";

export function initialService(): Service {
  const tables: Table[] = [
    ["08", "Main Dining Room", 2, 15, 19, "round"], ["09", "Main Dining Room", 4, 39, 19, "square"],
    ["12", "Main Dining Room", 4, 63, 19, "square"], ["13", "Main Dining Room", 4, 84, 19, "square"],
    ["14", "Main Dining Room", 4, 15, 68, "square"], ["15", "Main Dining Room", 4, 39, 68, "square"],
    ["10", "Main Dining Room", 2, 63, 68, "round"], ["11", "Main Dining Room", 6, 84, 68, "booth"],
    ["16", "Veranda", 4, 18, 51, "square"], ["17", "Veranda", 2, 40, 51, "round"],
    ["21", "Veranda", 4, 62, 51, "square"], ["22", "Veranda", 4, 84, 51, "square"],
  ].map(([id, section, count, x, y, shape]) => ({ id: String(id), label: "Table " + id, section: String(section), seats: Number(count), liveSeats: Number(count), maximum: id === "12" ? 6 : Number(count), x: Number(x), y: Number(y), shape: shape as Table["shape"], status: "Available" }));
  return {
    profile: { name: "Tamarind House", location: "Ludhiana", description: "Indian kitchen & tandoor", upiId: "", merchantName: "Tamarind House", address: "", contact: "", footer: "Thank you for dining with us." },
    tables,
    menu: [
      { id: "paneer", name: "Paneer tikka", category: "Starters", description: "Charred paneer, peppers and fresh mint.", price: 22000, sizes: [{ name: "Half", price: 22000 }, { name: "Full", price: 34000 }], choices: ["Mild", "Medium", "Hot"], extras: [{ name: "Extra mint dip", price: 4000 }], available: true, stock: null, station: "Tandoor", vegetarian: true, image: "/food/paneer.jpg" },
      { id: "butter", name: "Butter chicken", category: "Mains", description: "Tandoor chicken simmered in a rich tomato and fenugreek sauce.", price: 48000, available: true, stock: null, station: "Hot kitchen", image: "/food/butter-chicken.jpg" },
      { id: "dal", name: "Dal makhani", category: "Mains", description: "Slow-cooked black lentils finished with butter.", price: 31000, available: true, stock: null, station: "Hot kitchen", vegetarian: true },
      { id: "naan", name: "Garlic naan", category: "Breads", description: "Tandoor bread with garlic butter.", price: 9500, available: true, stock: null, station: "Tandoor", vegetarian: true },
      { id: "nimbu", name: "Nimbu soda", category: "Drinks", description: "Fresh lime and sparkling water.", price: 12000, available: true, stock: null, station: "Drinks" },
      { id: "cola", name: "Packaged Cola", category: "Drinks", description: "Chilled bottled cola.", price: 8000, available: true, stock: 12, station: "Counter" },
      { id: "water", name: "Sparkling water", category: "Drinks", description: "Chilled bottled sparkling water.", price: 9000, available: true, stock: 0, station: "Counter" },
    ],
    drafts: {}, orders: [], visits: [], requests: [], payments: [], moves: [], audit: [], staff: [], spare: 4,
  };
}

const getVisit = (service: Service, id: string) => service.visits.find((visit) => visit.id === id) ?? fail("This visit could not be found.", 404);
const getTable = (service: Service, id: string) => service.tables.find((table) => table.id === id && !table.retired) ?? fail("That table is unavailable.", 404);
const getItem = (service: Service, id: string) => service.menu.find((item) => item.id === id) ?? fail("That item is no longer available.", 404);
const getPayment = (service: Service, id: string) => service.payments.find((payment) => payment.id === id) ?? fail("Payment attempt not found.", 404);

export function unitPrice(item: MenuItem, line: Pick<LineInput, "size" | "choice" | "extras">) {
  const size = item.sizes?.find((option) => option.name === line.size);
  valid(item.sizes?.length ? size : !line.size, "Choose an available size for " + item.name + ".");
  valid(item.choices?.length ? item.choices.includes(line.choice ?? "") : !line.choice, "Choose an available option for " + item.name + ".");
  const extras = line.extras ?? [];
  valid(Array.isArray(extras) && extras.length <= 12 && new Set(extras).size === extras.length, "Please review the selected extras.");
  let price = size?.price ?? item.price;
  for (const name of extras) {
    const extra = item.extras?.find((option) => option.name === name);
    valid(extra, "An extra on " + item.name + " is no longer available.");
    price += extra.price;
  }
  return price;
}
function record(service: Service, actor: Actor, action: string, detail: string, visitId?: string, amount?: number) {
  service.audit.push({ id: randomUUID(), action, actor: actor.name, detail, visitId, amount, created: Date.now() });
}
function seatTables(service: Service, ids: string[], party: number) {
  valid(Array.isArray(ids) && ids.length > 0 && ids.length <= 6 && new Set(ids).size === ids.length, "Select one or more available tables.");
  const tables = ids.map((id) => getTable(service, id));
  valid(tables.every((table) => table.status === "Available" && !activeVisit(service, table.id)), "A table is no longer available. Review the floor plan.");
  valid(integer(party, 1, 80) && tables.reduce((count, table) => count + table.liveSeats, 0) >= party, "There are not enough live seats for this party.");
  return tables;
}
function endVisit(service: Service, visit: Visit, phase: "Closed" | "Released pending") {
  visit.phase = phase;
  visit.closed = Date.now();
  resolveRequests(service, visit.id, "Help");
  resolveRequests(service, visit.id, "Bill");
  if (phase === "Closed") resolveRequests(service, visit.id, "Payment check");
  for (const id of visit.tables) {
    const table = getTable(service, id);
    table.status = "Needs cleaning";
  }
}
function setRequest(service: Service, visit: Visit, kind: Request["kind"]) {
  const prior = service.requests.find((request) => request.visitId === visit.id && request.kind === kind && request.status !== "Resolved");
  const request: Request = prior ?? { id: randomUUID(), visitId: visit.id, kind, status: "New", created: Date.now() };
  if (!prior) service.requests.push(request);
  return request;
}
function resolveRequests(service: Service, visitId: string, kind: Request["kind"]) {
  for (const request of service.requests) if (request.visitId === visitId && request.kind === kind) request.status = "Resolved";
}
type Command =
  | { action: "seat"; tables: string[]; party: number; waiter?: string }
  | { action: "moveVisit"; visitId: string; tables: string[] }
  | { action: "tableStatus"; tableId: string; status: "Available" | "Needs cleaning" | "Out of service" }
  | { action: "moveChairs"; from: string; to: string; count: number }
  | { action: "returnChairs"; moveId: string }
  | { action: "order"; visitId: string; key: string; lines: LineInput[] }
  | { action: "advance"; orderId: string; lineId: string; status: "Preparing" | "Ready" | "Served" }
  | { action: "note"; orderId: string; lineId: string; note: string; reason: string }
  | { action: "void"; orderId: string; lineId: string; reason: string }
  | { action: "discount"; visitId: string; amount: number; reason: string }
  | { action: "request"; visitId: string; kind: Request["kind"] }
  | { action: "resolve"; id: string; status: "Acknowledged" | "Resolved" }
  | { action: "finalize"; visitId: string; expectedTotal: number }
  | { action: "startPayment"; visitId: string; method: PaymentMethod; replacement?: boolean }
  | { action: "confirmPayment"; visitId: string; method: PaymentMethod; amount: number; reference: string; attemptId?: string }
  | { action: "failPayment"; paymentId: string }
  | { action: "refund"; paymentId: string; method: string; reference: string }
  | { action: "close"; visitId: string }
  | { action: "release"; visitId: string; reason: string; owner: string; departed: boolean }
  | { action: "availability"; itemId: string; available: boolean }
  | { action: "stock"; itemId: string; delta: number; reason: string; lineId?: string }
  | { action: "draft"; item: MenuItem; create?: boolean }
  | { action: "publish"; itemId: string }
  | { action: "layout"; table: Table; create?: boolean }
  | { action: "profile"; profile: Partial<Profile> }
  | { action: "staff"; staff: Staff };

export type { Command };

export function apply(service: Service, actor: Actor, command: Command): unknown {
  const counter = actor.role === "counter";
  const manager = counter && actor.manager === true;
  const waiter = actor.role === "waiter";
  const kitchen = actor.role === "kitchen";
  const seat = counter || waiter;

  switch (command.action) {
    case "seat": {
      permitted(seat);
      const tables = seatTables(service, command.tables, command.party);
      const reservedCodes = new Set(service.visits.filter((entry) => entry.phase === "Open" || entry.phase === "Locked").map((entry) => entry.code));
      for (const table of tables) {
        const previous = service.visits.findLast((entry) => entry.tables.includes(table.id));
        if (previous) reservedCodes.add(previous.code);
      }
      let code = String(randomInt(100000, 1000000));
      while (reservedCodes.has(code)) code = String(randomInt(100000, 1000000));
      const visit: Visit = { id: randomUUID(), tables: command.tables, party: command.party, waiter: clean(command.waiter) || actor.name, code, phase: "Open", opened: Date.now(), discount: 0, receiptToken: randomUUID() };
      service.visits.push(visit);
      for (const table of tables) table.status = "Occupied";
      record(service, actor, "Opened visit", visitLabel(service, visit), visit.id);
      return visit;
    }
    case "moveVisit": {
      permitted(seat);
      const visit = getVisit(service, command.visitId);
      valid(visit.phase === "Open", "Only an open visit can move.");
      const tables = seatTables(service, command.tables, visit.party);
      for (const id of visit.tables) getTable(service, id).status = "Needs cleaning";
      for (const table of tables) table.status = "Occupied";
      const source = visitLabel(service, visit);
      visit.tables = command.tables;
      record(service, actor, "Moved visit", source + " to " + visitLabel(service, visit), visit.id);
      return visit;
    }
    case "tableStatus": {
      permitted(seat);
      const table = getTable(service, command.tableId);
      valid(!activeVisit(service, table.id), "An active visit is using this table.");
      valid(["Available", "Needs cleaning", "Out of service"].includes(command.status), "Choose a valid table status.");
      permitted(counter || (command.status === "Available" && (table.status === "Needs cleaning" || table.status === "Available")), "Waiters can mark cleaned tables available.");
      table.status = command.status;
      return table;
    }
    case "moveChairs": {
      permitted(seat);
      const from = command.from === "spare" ? null : getTable(service, command.from);
      const to = getTable(service, command.to);
      valid(from?.id !== to.id && integer(command.count, 1, 30), "Choose a different source and a chair count.");
      valid(!from || (from.status === "Available" && !activeVisit(service, from.id)), "Choose an available source table or spare chairs.");
      valid((from?.liveSeats ?? service.spare) >= command.count, "The source has fewer chairs now.");
      valid(to.liveSeats + command.count <= to.maximum, "The destination cannot fit that many chairs.");
      if (from) from.liveSeats -= command.count;
      else service.spare -= command.count;
      to.liveSeats += command.count;
      const move = { id: randomUUID(), from: command.from, to: to.id, count: command.count, returned: false, created: Date.now() };
      service.moves.push(move);
      return move;
    }
    case "returnChairs": {
      permitted(seat);
      const move = service.moves.find((item) => item.id === command.moveId) ?? fail("Chair move not found.", 404);
      if (move.returned) return move;
      const from = move.from === "spare" ? null : getTable(service, move.from);
      const to = getTable(service, move.to);
      const visit = activeVisit(service, to.id);
      const capacity = visit?.tables.reduce((sum, id) => sum + getTable(service, id).liveSeats, 0);
      valid(to.liveSeats >= move.count && (!visit || (capacity ?? 0) - move.count >= visit.party), "Returning these chairs would leave too few seats.");
      valid(!from || from.liveSeats + move.count <= from.maximum, "The return table cannot fit these chairs.");
      to.liveSeats -= move.count;
      if (from) from.liveSeats += move.count;
      else service.spare += move.count;
      move.returned = true;
      return move;
    }
    case "order": {
      const visit = getVisit(service, command.visitId);
      permitted(seat || (actor.role === "guest" && actor.visitId === visit.id));
      valid(visit.phase === "Open" || visit.phase === "Locked", "Ordering is closed for this visit.");
      valid(typeof command.key === "string" && command.key.length >= 12 && command.key.length <= 100, "Refresh and retry the order.");
      const previous = service.orders.find((order) => order.key === command.key && order.visitId === visit.id);
      const signature = JSON.stringify(command.lines);
      if (previous) {
        valid(previous.signature === signature && previous.creator === actor.id, "This order reference was already used.");
        return previous;
      }
      valid(visit.phase === "Open", "Ordering is closed for this visit.");
      valid(Array.isArray(command.lines) && command.lines.length > 0 && command.lines.length <= 50, "Add at least one item to your cart.");
      const stock = new Map<string, number>();
      const lines = command.lines.map((item): Line => {
        const dish = getItem(service, item.itemId);
        valid(available(dish), dish.name + " is sold out.");
        valid(integer(item.quantity, 1, 50), "Choose a valid quantity.");
        const price = unitPrice(dish, item);
        valid(price === item.expectedPrice, dish.name + " has a new price. Review your cart.");
        if (dish.stock !== null) stock.set(dish.id, (stock.get(dish.id) ?? 0) + item.quantity);
        return { ...item, extras: item.extras ?? [], note: clean(item.note, 240), id: randomUUID(), name: dish.name, unitPrice: price, station: dish.station, status: dish.stock === null ? "New" : "Ready", packaged: dish.stock !== null };
      });
      for (const [id, used] of stock) valid((getItem(service, id).stock ?? 0) >= used, getItem(service, id).name + " has fewer units available.");
      for (const [id, used] of stock) { const item = getItem(service, id); item.stock = item.stock! - used; }
      const order: Order = { id: "TH-" + String(1001 + service.orders.length), visitId: visit.id, creator: actor.id, source: actor.role, key: command.key, signature, lines, created: Date.now() };
      service.orders.push(order);
      record(service, actor, "Order accepted", order.id, visit.id);
      return order;
    }
    case "advance":
    case "note":
    case "void": {
      const order = service.orders.find((item) => item.id === command.orderId) ?? fail("Order not found.", 404);
      const line = order.lines.find((item) => item.id === command.lineId) ?? fail("Order item not found.", 404);
      const visit = getVisit(service, order.visitId);
      if (command.action === "advance") {
        permitted(command.status === "Served" ? waiter : kitchen);
        if (line.status === command.status) return line;
        valid(["Open", "Locked"].includes(visit.phase), "This visit has ended.");
        const next = { New: "Preparing", Preparing: "Ready", Ready: "Served", Served: "", Voided: "" };
        valid(next[line.status] === command.status, "This dish already changed. Refresh the ticket.");
        line.status = command.status;
      } else if (command.action === "note") {
        permitted(waiter);
        valid(visit.phase === "Open" && ["New", "Preparing"].includes(line.status) && clean(command.reason), "Confirm the change with the kitchen while the dish is still in preparation.");
        line.note = clean(command.note, 240);
        record(service, actor, "Chef note changed", clean(command.reason), visit.id);
      } else {
        permitted(manager);
        valid(visit.phase === "Open" && !paidAt(service, visit.id) && clean(command.reason), "An open, unpaid visit and a reason are required.");
        if (line.status === "Voided") return line;
        line.status = "Voided";
        record(service, actor, "Void", line.name + " · " + clean(command.reason), visit.id, line.unitPrice * line.quantity);
      }
      return line;
    }
    case "discount": {
      permitted(manager);
      const visit = getVisit(service, command.visitId);
      valid(visit.phase === "Open" && integer(command.amount, 1, totalAt(service, visit)) && clean(command.reason), "Enter a valid discount and reason on an open bill.");
      visit.discount += command.amount;
      record(service, actor, "Discount", clean(command.reason), visit.id, command.amount);
      return visit;
    }
    case "request": {
      const visit = getVisit(service, command.visitId);
      permitted(command.kind === "Payment check" ? waiter : actor.role === "guest" && actor.visitId === visit.id);
      valid(["Help", "Bill", "Payment check"].includes(command.kind) && ["Open", "Locked"].includes(visit.phase), "This visit cannot receive new requests.");
      valid(command.kind !== "Bill" || visit.phase === "Open", "The bill is already finalized.");
      return setRequest(service, visit, command.kind);
    }
    case "resolve": {
      permitted(seat);
      const request = service.requests.find((item) => item.id === command.id) ?? fail("Request not found.", 404);
      valid(["Acknowledged", "Resolved"].includes(command.status), "Choose a valid request status.");
      if (request.status !== "Resolved") { request.status = command.status; request.owner = actor.name; }
      return request;
    }
    case "finalize": {
      permitted(waiter);
      const visit = getVisit(service, command.visitId);
      if (visit.phase === "Locked") return visit;
      valid(visit.phase === "Open", "This visit is no longer open.");
      const total = totalAt(service, visit);
      valid(total === command.expectedTotal, "The bill changed. Review the new total.");
      valid(ordersAt(service, visit.id).flatMap((order) => order.lines).every((line) => ["Served", "Voided"].includes(line.status)), "Resolve the items still in preparation first.");
      visit.phase = "Locked";
      visit.total = total;
      visit.finalized = Date.now();
      resolveRequests(service, visit.id, "Bill");
      return visit;
    }
    case "startPayment": {
      const visit = getVisit(service, command.visitId);
      permitted(counter || (actor.role === "guest" && actor.visitId === visit.id));
      valid(visit.phase === "Locked" && !paidAt(service, visit.id), "This bill is not awaiting payment.");
      valid(["UPI", "Card", "Cash"].includes(command.method), "Select a supported payment method.");
      if (command.method === "UPI" && !counter) valid(service.profile.upiId, "Ask the Counter for the merchant UPI QR.");
      const pending = paymentsAt(service, visit.id).find((payment) => payment.status === "Pending");
      if (pending && !command.replacement) {
        valid(pending.method === command.method, "Ask the Counter to review the pending payment before switching.");
        return pending;
      }
      if (command.replacement) permitted(counter);
      const payment: Payment = { id: randomUUID(), visitId: visit.id, method: command.method, amount: totalAt(service, visit), reference: "", status: "Pending", created: Date.now() };
      service.payments.push(payment);
      return payment;
    }
    case "confirmPayment": {
      permitted(counter);
      const visit = getVisit(service, command.visitId);
      valid(["Locked", "Released pending", "Closed"].includes(visit.phase), "Finalize the bill before taking payment.");
      valid(["UPI", "Card", "Cash"].includes(command.method), "Select a supported payment method.");
      const reference = clean(command.reference, 100);
      valid(reference && command.amount === totalAt(service, visit), "Match the payment reference and full bill amount.");
      const existing = service.payments.find((payment) => payment.reference.toLowerCase() === reference.toLowerCase() && payment.reference);
      if (existing) {
        valid(existing.visitId === visit.id && existing.method === command.method, "That payment reference belongs to another payment.");
        return existing;
      }
      const attempt = command.attemptId ? getPayment(service, command.attemptId) : undefined;
      valid(!attempt || (attempt.visitId === visit.id && attempt.method === command.method && attempt.status === "Pending"), "Select a pending attempt on this bill.");
      const applied = paidAt(service, visit.id);
      valid(visit.phase !== "Closed" || applied, "This closed bill has no confirmed sale.");
      const payment: Payment = attempt ?? { id: randomUUID(), visitId: visit.id, method: command.method, amount: command.amount, reference, status: "Pending", created: Date.now() };
      payment.reference = reference;
      payment.status = applied ? "Excess" : "Applied";
      payment.confirmed = Date.now();
      if (!attempt) service.payments.push(payment);
      if (!applied) {
        visit.receiptExpires = Date.now() + 24 * 60 * 60_000;
        const { name, address, contact, footer } = service.profile;
        visit.receiptProfile = { name, address, contact, footer, tableLabel: visitLabel(service, visit) };
        if (visit.phase === "Released pending") visit.phase = "Closed";
      }
      record(service, actor, applied ? "Excess payment" : "Payment confirmed", payment.method + " · " + reference, visit.id, command.amount);
      resolveRequests(service, visit.id, "Payment check");
      return payment;
    }
    case "failPayment": {
      permitted(counter);
      const payment = getPayment(service, command.paymentId);
      valid(["Pending", "Failed"].includes(payment.status), "This payment is already confirmed.");
      payment.status = "Failed";
      return payment;
    }
    case "refund": {
      permitted(manager);
      const payment = getPayment(service, command.paymentId);
      if (payment.status === "Refunded") return payment;
      const reference = clean(command.reference, 100);
      valid(payment.status === "Excess" && reference && clean(command.method), "Verify the duplicate credit and record the refund reference.");
      valid(!service.payments.some((item) => item.refundReference === reference), "That refund reference is already recorded.");
      payment.status = "Refunded";
      payment.refundReference = reference;
      payment.refundMethod = clean(command.method);
      payment.refunded = Date.now();
      record(service, actor, "Refund", payment.refundMethod + " · " + reference, payment.visitId, payment.amount);
      return payment;
    }
    case "close": {
      permitted(counter);
      const visit = getVisit(service, command.visitId);
      if (visit.phase === "Closed") return visit;
      valid(visit.phase === "Locked" && paidAt(service, visit.id), "Confirm payment before closing the visit.");
      endVisit(service, visit, "Closed");
      return visit;
    }
    case "release": {
      permitted(manager);
      const visit = getVisit(service, command.visitId);
      if (visit.phase === "Released pending") return visit;
      valid(visit.phase === "Locked" && !paidAt(service, visit.id) && paymentsAt(service, visit.id).some((item) => item.method === "UPI" && item.status === "Pending"), "This exception applies only to a pending UPI bill.");
      valid(command.departed === true && clean(command.reason) && clean(command.owner), "Confirm departure and record a reason and follow-up owner.");
      visit.releaseOwner = clean(command.owner);
      endVisit(service, visit, "Released pending");
      record(service, actor, "Released pending visit", clean(command.reason), visit.id);
      return visit;
    }
    case "availability": {
      permitted(kitchen || counter);
      const item = getItem(service, command.itemId);
      valid(item.stock === null && typeof command.available === "boolean", "Adjust the recorded count for packaged drinks.");
      item.available = command.available;
      return item;
    }
    case "stock": {
      permitted(counter);
      const item = getItem(service, command.itemId);
      valid(item.stock !== null && integer(command.delta, -9999, 9999) && item.stock + command.delta >= 0 && clean(command.reason), "Record a valid stock adjustment and reason.");
      if (command.lineId) {
        const previous = service.audit.find((entry) => entry.action === "Stock return" && entry.detail.startsWith(command.lineId + " · "));
        if (previous) return item;
        const line = service.orders.flatMap((order) => order.lines).find((entry) => entry.id === command.lineId);
        valid(line?.packaged && line.status === "Voided" && line.itemId === item.id && line.quantity === command.delta, "Select the voided quantity actually returned.");
        record(service, actor, "Stock return", command.lineId + " · " + clean(command.reason));
      } else record(service, actor, "Stock adjustment", item.name + " · " + clean(command.reason));
      item.stock += command.delta;
      return item;
    }
    case "draft": {
      permitted(manager);
      const item = command.item;
      valid(item && /^[a-z0-9-]{1,65}$/.test(item.id) && clean(item.name) && clean(item.category) && clean(item.station) && integer(item.price, 0, 100_000_000), "Check the required menu fields.");
      valid(!command.create || (!Object.hasOwn(service.drafts, item.id) && !service.menu.some((entry) => entry.id === item.id)), "A menu item or draft already uses that name. Choose a different name.");
      valid(item.stock === null || integer(item.stock, 0, 9999), "Enter a valid initial stock count.");
      for (const option of [...(item.sizes ?? []), ...(item.extras ?? [])]) valid(clean(option.name) && integer(option.price, 0, 100_000_000), "Check the option price and label.");
      service.drafts[item.id] = { ...item, name: clean(item.name), description: clean(item.description, 400), category: clean(item.category), station: clean(item.station), image: item.image?.startsWith("/food/") ? item.image : undefined };
      return service.drafts[item.id];
    }
    case "publish": {
      permitted(manager);
      const draft = service.drafts[command.itemId];
      valid(draft, "Save a draft before publishing.");
      const index = service.menu.findIndex((item) => item.id === draft.id);
      if (index >= 0) {
        const live = service.menu[index];
        valid((live.stock === null) === (draft.stock === null), "Create a new item to switch its inventory type.");
        service.menu[index] = { ...draft, stock: live.stock, available: live.available };
      } else service.menu.push(draft);
      delete service.drafts[command.itemId];
      record(service, actor, "Menu published", draft.name);
      return draft;
    }
    case "layout": {
      permitted(manager);
      const submitted = command.table;
      const id = normalizeTableId(submitted?.id);
      valid(id, "Use up to 20 letters, numbers, or hyphens for the table ID. Spaces become hyphens.");
      const item = { ...submitted, id };
      valid(clean(item.label) && clean(item.section) && integer(item.seats, 1, 40) && integer(item.maximum, item.seats, 50) && integer(item.x, 5, 95) && integer(item.y, 5, 95), "Check the table label, section, seat counts, and position.");
      valid(["round", "square", "booth"].includes(item.shape), "Choose a supported table shape.");
      const current = service.tables.find((table) => table.id === id);
      valid(!command.create || !current, "That table ID is already in use. Choose a different ID.");
      if (current) {
        const seatsChanged = current.seats !== item.seats || current.maximum !== item.maximum;
        if (seatsChanged || item.retired) {
          valid(!activeVisit(service, current.id) && !service.moves.some((move) => !move.returned && [move.from, move.to].includes(current.id)), "Resolve the table’s active visit or chair movement first.");
        }
        Object.assign(current, { ...item, status: current.status, liveSeats: seatsChanged ? item.seats : current.liveSeats });
      } else service.tables.push({ ...item, status: "Available", liveSeats: item.seats });
      return item;
    }
    case "profile": {
      permitted(manager);
      if (command.profile.featuredItemId !== undefined) {
        const featured = clean(command.profile.featuredItemId, 65);
        valid(!featured || service.menu.some((item) => item.id === featured && !item.archived), "Choose a published menu item to feature.");
        service.profile.featuredItemId = featured;
      }
      for (const key of ["name", "location", "description", "upiId", "merchantName", "address", "contact", "footer"] as const) {
        if (typeof command.profile[key] === "string") service.profile[key] = clean(command.profile[key], 250);
      }
      valid(service.profile.name, "Enter a restaurant name.");
      valid(!service.profile.upiId || /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+$/.test(service.profile.upiId), "Enter a valid merchant UPI ID.");
      return service.profile;
    }
    case "staff": {
      permitted(manager);
      const item = command.staff;
      valid(item && ["counter", "waiter", "kitchen"].includes(item.role) && clean(item.name), "Enter a staff name and role.");
      const username = normalizeStaffUsername(item.username);
      valid(username, "Use 3–30 letters, numbers, periods, or underscores for the username.");
      const current = service.staff.find((entry) => entry.id === item.id);
      valid(!service.staff.some((entry) => entry.id !== item.id && entry.username === username), "That username is already in use.");
      valid(!current || current.username === username, "Staff sign-in names are fixed after the account is created.");
      valid(item.id !== actor.id || (item.manager && item.active && item.role === "counter"), "You cannot remove your own manager access.");
      const saved: Staff = {
        id: item.id, username, name: clean(item.name), role: item.role, active: item.active === true,
        manager: item.role === "counter" && item.manager === true,
        authUserId: current?.authUserId,
        provisioning: current ? current.provisioning : item.provisioning === true,
      };
      if (current) Object.assign(current, saved, { id: current.id });
      else service.staff.push(saved);
      record(service, actor, "Staff permissions changed", saved.name);
      return saved;
    }
    default: return fail("Action not recognized.", 400);
  }
}
