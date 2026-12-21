"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Armchair, ArrowRight, Bell, ClipboardList, Grid2X2, HandPlatter, Plus, Search } from "lucide-react";
import type { Actor, Line, LineInput, MenuItem, Request, Service, Visit } from "@/lib/service";
import { activeVisit, available, ordersAt, paidAt, paymentsAt, totalAt, visitLabel } from "@/lib/view-model";
import { Back, Badge, Empty, FormField, Heading, money, time, useActions } from "./common";
import { DishForm, LineOptions } from "./guest";

type Props = { state: Service; page?: string; actions: ReturnType<typeof useActions> };
const waiterTabs = [
  { label: "Tables", href: "/waiter", page: "", Icon: Grid2X2 },
  { label: "Pickups", href: "/waiter/pickups", page: "pickups", Icon: HandPlatter },
  { label: "Requests", href: "/waiter/requests", page: "requests", Icon: Bell },
];
function minutesSince(at: number) { return Math.max(0, Math.floor((Date.now() - at) / 60_000)); }
function duration(at: number) { return minutesSince(at) + " min"; }
type PendingRequest = { request: Request; visit: Visit; sections: string[] };
const requestKinds = ["All open", "Help", "Bill", "Payment check"] as const;

function pendingRequests(state: Service): PendingRequest[] {
  const visits = new Map(state.visits.map((visit) => [visit.id, visit]));
  const tables = new Map(state.tables.map((table) => [table.id, table.section]));
  return state.requests.flatMap((request) => {
    const visit = visits.get(request.visitId);
    if (!visit || request.status === "Resolved") return [];
    if (visit.phase !== "Open" && visit.phase !== "Locked" && !(visit.phase === "Released pending" && request.kind === "Payment check")) return [];
    const sections = [...new Set(visit.tables.flatMap((table) => tables.get(table) ?? []))];
    return [{ request, visit, sections }];
  });
}

export function Kitchen({ state, page, actions }: Props) {
  const [station, setStation] = useState("All stations");
  const [search, setSearch] = useState("");
  const [soldOut, setSoldOut] = useState(false);
  const menu = state.menu.filter((item) => item.stock === null && !item.archived);
  const stations = ["All stations", ...new Set(menu.map((item) => item.station))];
  const phase = page === "availability";
  const matches = (value: string) => station === "All stations" || value === station;
  return <main className="kitchen-content"><Heading title={phase ? "Menu Availability" : "Kitchen Board"} subtitle={phase ? "Changes affect new orders as soon as they save." : "New tickets, preparation, and waiter pickup."} actions={<nav className="actions"><Link className={"button " + (!phase ? "selected" : "")} href="/kitchen">Kitchen board</Link><Link className={"button " + (phase ? "selected" : "")} href="/kitchen/availability">Menu availability</Link></nav>} />
    <div className="actions kitchen-filters"><select aria-label="Kitchen station" value={station} onChange={(event) => setStation(event.target.value)}>{stations.map((entry) => <option key={entry}>{entry}</option>)}</select>{phase && <><div className="search-input"><Search size={17} /><input placeholder="Find a dish" value={search} onChange={(event) => setSearch(event.target.value)} /></div><button className={soldOut ? "selected" : ""} onClick={() => setSoldOut(!soldOut)}>Sold out only</button></>}</div>
    {phase ? <section className="panel kitchen-menu">{menu.filter((item) => matches(item.station) && item.name.toLowerCase().includes(search.toLowerCase()) && (!soldOut || !item.available)).map((item) => <div className="list-row" key={item.id}><div><strong>{item.name}</strong><small>{item.station}</small></div><div className="actions"><Badge>{item.available ? "Available" : "Sold out"}</Badge><button className={item.available ? "" : "primary"} disabled={actions.pending} onClick={() => actions.send({ action: "availability", itemId: item.id, available: !item.available })}>{item.available ? "Mark sold out" : "Restore availability"}</button></div></div>)}
    <p className="muted">Accepted items stay on the kitchen board. Contact the waiter if an accepted dish cannot be fulfilled.</p></section> :
    <div className="kitchen-board">{(["New", "Preparing", "Ready"] as const).map((stage) => {
      const orders = state.orders.flatMap((order) => {
        const visit = state.visits.find((item) => item.id === order.visitId);
        const lines = order.lines.filter((line) => line.status === stage && matches(line.station) && !line.packaged);
        return visit && ["Open", "Locked"].includes(visit.phase) && lines.length ? [{ order, visit, lines }] : [];
      });
      return <section className="kitchen-lane" data-stage={stage} key={stage}><header><h2>{stage === "Ready" ? "Ready for pickup" : stage}</h2><span>{orders.length}</span></header>
        {orders.length === 0 ? <Empty>No tickets here.</Empty> : orders.map(({ order, visit, lines }) => <article className="ticket" key={order.id}><div className="ticket-top"><div><h3>{visitLabel(state, visit)}</h3><small>{order.id} · {visit.waiter}</small></div><Badge tone={minutesSince(order.created) >= 10 ? "amber" : "neutral"}>{duration(order.created)}</Badge></div>
          {lines.map((line) => <div className="ticket-line" key={line.id}><div><strong>{line.quantity} × {line.name}</strong><small>{line.station}</small><LineOptions line={line} /></div>{stage !== "Ready" && <button className="primary" disabled={actions.pending} onClick={() => actions.send({ action: "advance", orderId: order.id, lineId: line.id, status: stage === "New" ? "Preparing" : "Ready" })}>{stage === "New" ? "Start" : "Mark ready"}</button>}</div>)}
        </article>)}
      </section>;
    })}</div>}
  </main>;
}

export function Waiter({ state, actor, page = "", detail, actions }: Props & { actor: Actor; detail?: string }) {
  const pending = pendingRequests(state);
  const newRequests = pending.filter(({ request }) => request.status === "New");
  const latest = newRequests.at(-1);
  return <main className="waiter-main">
    <div className={latest ? "waiter-notification" : undefined} role="status" aria-atomic="true">
      {latest && <><Bell size={19} aria-hidden="true" /><div><strong>{newRequests.length} new {newRequests.length === 1 ? "request" : "requests"}</strong><small>{latest.request.kind} · {visitLabel(state, latest.visit)}</small></div>{page !== "requests" && <Link className="button" href="/waiter/requests">View requests</Link>}</>}
    </div>
    {page === "order" ? <WaiterOrder key={detail} state={state} detail={detail} actions={actions} /> : page === "visit" ? <WaiterVisit key={detail} state={state} detail={detail} actions={actions} /> : page === "pickups" ? <Pickups state={state} actions={actions} /> : page === "requests" ? <Requests state={state} actions={actions} pending={pending} /> : <WaiterTables state={state} actor={actor} actions={actions} />}
    <nav className="phone-nav" aria-label="Waiter navigation">{waiterTabs.map(({ label, href, page: tab, Icon }) => <Link key={href} href={href} aria-current={(page === tab || (!tab && ["visit", "order"].includes(page))) ? "page" : undefined}><span className="nav-icon"><Icon size={20} />{tab === "requests" && pending.length > 0 && <span className="nav-count">{pending.length}</span>}</span>{label}</Link>)}</nav>
  </main>;
}

function WaiterTables({ state, actor, actions }: { state: Service; actor: Actor; actions: ReturnType<typeof useActions> }) {
  const router = useRouter();
  const [party, setParty] = useState(4);
  const [selection, setSelection] = useState<string[]>([]);
  const [showChairs, setShowChairs] = useState(false);
  const [source, setSource] = useState("spare");
  const [destination, setDestination] = useState("12");
  const [count, setCount] = useState(1);
  const open = state.visits.filter((visit) => ["Open", "Locked"].includes(visit.phase));
  const tables = state.tables.filter((table) => !table.retired && table.status === "Available");
  const cleaning = state.tables.filter((table) => !table.retired && table.status === "Needs cleaning");
  const capacity = tables.filter((table) => selection.includes(table.id)).reduce((sum, table) => sum + table.liveSeats, 0);
  const recommended = tables.filter((table) => table.liveSeats >= party).sort((left, right) => left.liveSeats - right.liveSeats)[0];
  return <div className="waiter-content stack"><Heading title="Tables" subtitle={"Dine-in service · " + actor.name} />
    {cleaning.length > 0 && <section className="panel stack"><h2>Needs cleaning</h2>{cleaning.map((table) => <div className="list-row" key={table.id}>
      <div><strong>{table.label}</strong><small>{table.section}</small></div>
      <button disabled={actions.pending} onClick={async () => {
        if (await actions.send({ action: "tableStatus", tableId: table.id, status: "Available" })) actions.setMessage(table.label + " is available.");
      }}>Mark clean and available</button>
    </div>)}</section>}
    <section className="panel stack"><div className="actions spread"><h2>Seat a party</h2><button className="quiet" onClick={() => setShowChairs(!showChairs)}><Armchair size={17} /> Move chairs</button></div>
      {showChairs && <form className="stack soft-panel" onSubmit={async (event) => { event.preventDefault(); if (await actions.send({ action: "moveChairs", from: source, to: destination, count })) setShowChairs(false); }}>
        <FormField title="Move from"><select value={source} onChange={(event) => setSource(event.target.value)}><option value="spare">Spare chairs · {state.spare}</option>{tables.map((table) => <option key={table.id} value={table.id}>{table.label} · {table.liveSeats} seats</option>)}</select></FormField>
        <FormField title="Move to"><select value={destination} onChange={(event) => setDestination(event.target.value)}>{state.tables.filter((entry) => !entry.retired).map((table) => <option key={table.id} value={table.id}>{table.label} · {table.liveSeats} seats</option>)}</select></FormField>
        <FormField title="Chairs"><input type="number" min={1} max={20} value={count} onChange={(event) => setCount(Number(event.target.value))} required /></FormField><button className="primary" disabled={actions.pending}>Record chair move</button>
      </form>}
      <FormField title="Guests"><input type="number" min={1} max={80} value={party} onChange={(event) => setParty(Number(event.target.value))} /></FormField>
      <div className="seating-list">{tables.map((table) => <label className={"queue-row " + (selection.includes(table.id) ? "chosen" : "")} key={table.id}><input type="checkbox" checked={selection.includes(table.id)} onChange={() => setSelection((items) => items.includes(table.id) ? items.filter((id) => id !== table.id) : [...items, table.id])} /><span className="grow"><strong>{table.label}</strong><small>{table.section} · {table.liveSeats} live seats{table.liveSeats < table.seats && " · chairs on loan"}</small></span>{table.id === recommended?.id && <Badge tone="green">Fits</Badge>}</label>)}</div>
      <div className="actions spread"><small>{selection.length ? selection.length + " selected · " + capacity + " live seats" : "Choose one or more tables"}</small><button className="primary" disabled={actions.pending || capacity < party || party < 1 || selection.length === 0} onClick={async () => { const result = await actions.send({ action: "seat", tables: selection, party, waiter: actor.name }); if (result) router.push("/waiter/visit/" + result.id); }}>Open visit <ArrowRight size={16} /></button></div>
    </section>
    <section className="panel stack"><h2>Active visits</h2>{open.length ? open.map((visit) => <div className="queue-row" key={visit.id}><Link className="grow" href={"/waiter/visit/" + visit.id}><strong>{visitLabel(state, visit)}</strong><small>{visit.party} guests · {visit.waiter}</small></Link><Badge>{visit.phase}</Badge>{visit.phase === "Open" && <Link className="button quiet" href={"/waiter/order/" + visit.id} aria-label={"Add order for " + visitLabel(state, visit)}><Plus size={17} /></Link>}</div>) : <Empty>No parties seated yet.</Empty>}</section>
    {state.moves.some((move) => !move.returned) && <section className="panel stack"><h2>Chair returns</h2>{state.moves.filter((move) => !move.returned).map((move) => <div className="list-row" key={move.id}><span>{move.count} at Table {move.to}<small>Return to {move.from === "spare" ? "spare chairs" : "Table " + move.from}</small></span><button onClick={() => { if (window.confirm("Have the chairs physically been returned?")) actions.send({ action: "returnChairs", moveId: move.id }); }}>Record return</button></div>)}</section>}
  </div>;
}

function WaiterVisit({ state, detail, actions }: Props & { detail?: string }) {
  const visit = state.visits.find((item) => item.id === detail);
  const [editing, setEditing] = useState<{ orderId: string; lineId: string; note: string; reason: string } | null>(null);
  return <div className="waiter-content stack"><Back href="/waiter">Tables</Back>{visit ? <>
    <Heading title={visitLabel(state, visit)} subtitle={visit.party + " guests · " + visit.waiter} /><Badge>{visit.phase}</Badge>
    {["Open", "Locked"].includes(visit.phase) && <section className="code-card"><small>Guest join code</small><strong>{visit.code.replace(/^(\d{3})(\d{3})$/, "$1 $2")}</strong><span>Valid until this visit closes.</span></section>}
    {visit.phase === "Open" && <Link className="button primary" href={"/waiter/order/" + visit.id}>Add order for {visitLabel(state, visit)}</Link>}
    <section className="panel stack"><h2>Orders and bill</h2>{ordersAt(state, visit.id).map((order) => <details className="bill-round" key={order.id}><summary>{order.id}<small>{time(order.created)}</small></summary>{order.lines.map((line) => <div className="list-row" key={line.id}><div><strong>{line.quantity} × {line.name}</strong><LineOptions line={line} /><Badge>{line.status}</Badge></div>{visit.phase === "Open" && ["New", "Preparing"].includes(line.status) && <button className="quiet mini" onClick={() => setEditing({ orderId: order.id, lineId: line.id, note: line.note ?? "", reason: "" })}>Update chef note</button>}</div>)}</details>)}<div className="list-row total"><span>Table bill</span><strong>{money(totalAt(state, visit))}</strong></div>
    {editing && <form className="stack soft-panel" onSubmit={async (event) => { event.preventDefault(); if (await actions.send({ action: "note", ...editing })) setEditing(null); }}><p>Confirm with the kitchen before recording a change to a submitted item.</p><FormField title="Updated note"><textarea maxLength={240} value={editing.note} onChange={(event) => setEditing({ ...editing, note: event.target.value })} /></FormField><FormField title="Reason"><input required value={editing.reason} onChange={(event) => setEditing({ ...editing, reason: event.target.value })} /></FormField><div className="actions"><button className="primary" disabled={actions.pending}>Send change</button><button type="button" onClick={() => setEditing(null)}>Cancel</button></div></form>}
    {visit.phase === "Open" && ordersAt(state, visit.id).length > 0 && <button onClick={() => { if (window.confirm("Finalize this bill at " + money(totalAt(state, visit)) + "?")) actions.send({ action: "finalize", visitId: visit.id, expectedTotal: totalAt(state, visit) }); }}>Finalize bill</button>}
    {visit.phase === "Locked" && !paidAt(state, visit.id) && <button onClick={() => actions.send({ action: "request", visitId: visit.id, kind: "Payment check" })}>Ask Counter to verify payment</button>}</section>
  </> : <Empty>This table visit was not found.</Empty>}</div>;
}

function WaiterOrder({ state, detail, actions }: Props & { detail?: string }) {
  const router = useRouter();
  const visit = state.visits.find((item) => item.id === detail);
  const [selected, setSelected] = useState<MenuItem | null>(null);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<(LineInput & { name: string })[]>([]);
  const [key, setKey] = useState("");
  if (!visit) return <div className="waiter-content"><Empty>Select an open table visit before ordering.</Empty></div>;
  const total = cart.reduce((sum, line) => sum + line.quantity * line.expectedPrice, 0);
  return <div className="waiter-content stack"><Back href={"/waiter/visit/" + visit.id}>Table visit</Back><Heading title="Add order" subtitle={visitLabel(state, visit) + " · " + visit.party + " guests"} />
    <div className="search-input"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a dish" /></div>
    {selected ? <section className="panel stack"><div className="actions spread"><h2>{selected.name}</h2><button className="quiet" onClick={() => setSelected(null)}>Back to menu</button></div><DishForm key={selected.id} item={selected} onAdd={(line) => { setCart((lines) => [...lines, { ...line, name: selected.name }]); setSelected(null); setKey(""); }} action="Add item" /></section> :
      <section className="panel">{state.menu.filter((item) => !item.archived && item.name.toLowerCase().includes(search.toLowerCase())).map((item) => <div className="list-row" key={item.id}><span><strong>{item.name}</strong><small>{money(item.price)} · {item.category}</small></span><button className="quiet" disabled={!available(item)} onClick={() => setSelected(item)}>{available(item) ? "Add" : "Sold out"}</button></div>)}</section>}
    {cart.length > 0 && <section className="panel stack"><h2>Order review</h2>{cart.map((line, index) => <div className="list-row" key={index}><div><strong>{line.quantity} × {line.name}</strong><LineOptions line={line} /></div><div className="stack end"><strong>{money(line.quantity * line.expectedPrice)}</strong><button className="quiet mini" onClick={() => { setCart(cart.filter((_, position) => position !== index)); setKey(""); }}>Remove</button></div></div>)}<div className="list-row total"><span>Order total</span><strong>{money(total)}</strong></div><button className="primary" disabled={actions.pending || visit.phase !== "Open"} onClick={async () => {
      const submission = key || crypto.randomUUID(); setKey(submission);
      if (await actions.send({ action: "order", visitId: visit.id, key: submission, lines: cart.map(({ name, ...line }) => line) })) { actions.setMessage("Order sent to preparation."); router.push("/waiter/visit/" + visit.id); }
    }}>Send to {visitLabel(state, visit)}</button></section>}
  </div>;
}

function Pickups({ state, actions }: Props) {
  const orders = state.orders.flatMap((order) => {
    const visit = state.visits.find((entry) => entry.id === order.visitId);
    const ready = order.lines.filter((line) => line.status === "Ready");
    return visit && ["Open", "Locked"].includes(visit.phase) && ready.length ? [{ order, visit, ready }] : [];
  });
  return <div className="waiter-content stack"><Heading title="Pickups" subtitle="Collect ready dishes and record them after serving." />
    {orders.length ? orders.map(({ order, visit, ready }) => <article className="panel stack pickup" key={order.id}><div className="actions spread"><div><h2>{visitLabel(state, visit)}</h2><small>{order.id} · {duration(order.created)} since order</small></div><Badge>Ready</Badge></div>
      {ready.map((line) => <div className="list-row" key={line.id}><div><strong>{line.quantity} × {line.name}</strong><small>Pick up at {line.station}</small><LineOptions line={line} /></div><button className="primary" disabled={actions.pending} onClick={() => actions.send({ action: "advance", orderId: order.id, lineId: line.id, status: "Served" })}>Mark served</button></div>)}
      {order.lines.some((line) => ["Preparing", "New"].includes(line.status)) && <small>More items in this round are still preparing.</small>}
    </article>) : <Empty>No dishes waiting for pickup.</Empty>}
  </div>;
}

function Requests({ state, actions, pending }: Props & { pending: PendingRequest[] }) {
  const [filter, setFilter] = useState<typeof requestKinds[number]>("All open");
  const [section, setSection] = useState("");
  const [review, setReview] = useState<string | null>(null);
  const sections = [...new Set([...state.tables.filter((table) => !table.retired).map((table) => table.section), ...pending.flatMap((entry) => entry.sections)])];
  const inSection = pending.filter((entry) => !section || entry.sections.includes(section));
  const requests = inSection.filter(({ request }) => filter === "All open" || request.kind === filter);
  const selected = state.visits.find((visit) => visit.id === review);
  return <div className="waiter-content stack"><Heading title="Requests" subtitle="Assistance, bill review, and payment checks." />
    <FormField title="Dining section"><select value={section} onChange={(event) => setSection(event.target.value)}><option value="">All sections ({pending.length})</option>{sections.map((name) => <option key={name} value={name}>{name} ({pending.filter((entry) => entry.sections.includes(name)).length})</option>)}</select></FormField>
    <div className="chips">{requestKinds.map((name) => <button aria-pressed={filter === name} className={filter === name ? "selected" : ""} key={name} onClick={() => setFilter(name)}>{name} <span className="filter-count">{name === "All open" ? inSection.length : inSection.filter(({ request }) => request.kind === name).length}</span></button>)}</div>
    {requests.length ? requests.map(({ request, visit }) => (
      <article className="panel stack" key={request.id}><div className="actions spread"><div><h2>{visitLabel(state, visit)}</h2><small>{request.kind} · {duration(request.created)}</small></div><Badge>{request.status}</Badge></div>
        {request.kind === "Bill" ? <button className="primary" onClick={() => setReview(visit.id)}>Review bill · {money(totalAt(state, visit))}</button> : request.kind === "Payment check" ? <p>Counter notified. The bill stays pending until payment is verified.</p> : <button onClick={() => actions.send({ action: "resolve", id: request.id, status: request.status === "New" ? "Acknowledged" : "Resolved" })}>{request.status === "New" ? "Acknowledge" : "Resolve request"}</button>}
      </article>
    )) : <Empty>No open requests.</Empty>}
    {selected && <section className="panel stack"><h2>Review {visitLabel(state, selected)}</h2>{ordersAt(state, selected.id).flatMap((order) => order.lines).filter((line) => line.status !== "Voided").map((line) => <div className="list-row" key={line.id}><div><strong>{line.quantity} × {line.name}</strong><LineOptions line={line} /></div><Badge>{line.status}</Badge></div>)}<div className="list-row total"><strong>Final total</strong><strong>{money(totalAt(state, selected))}</strong></div><p>Guests can choose payment after you finalize. New orders will pause.</p><button className="primary" disabled={actions.pending} onClick={async () => { if (await actions.send({ action: "finalize", visitId: selected.id, expectedTotal: totalAt(state, selected) })) setReview(null); }}>Finalize bill</button></section>}
    {state.visits.filter((visit) => visit.phase === "Locked" && !paidAt(state, visit.id) && paymentsAt(state, visit.id).some((item) => item.method === "UPI" && item.status === "Pending")).map((visit) => <article className="panel stack" key={visit.id}><h2>{visitLabel(state, visit)} · UPI</h2><button onClick={() => actions.send({ action: "request", visitId: visit.id, kind: "Payment check" })}>Ask Counter to verify</button></article>)}
  </div>;
}
