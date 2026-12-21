"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Armchair, ArrowRightLeft, Bell, CirclePlus, Clock3, ExternalLink, Grid2X2, MapPin, Pencil, RotateCcw, Search, Users, X } from "lucide-react";
import { activeVisit, ordersAt, paidAt, paymentsAt, totalAt, visitLabel } from "@/lib/view-model";
import type { Actor, PaymentMethod, Service, Table, Visit } from "@/lib/service";
import { Badge, Empty, FormField, Heading, money, shortBill, time, useActions } from "./common";
import { LineOptions, ReceiptApp } from "./guest";
import { Admin } from "./counter-admin";

type Props = { state: Service; actor: Actor; page: string; detail?: string; actions: ReturnType<typeof useActions> };
export function Counter(props: Props) {
  const { page, detail } = props;
  if (page === "orders") return <CounterOrders {...props} />;
  if (page === "payments") return <CounterPayments {...props} />;
  if (page === "report") return <Report state={props.state} />;
  if (page === "receipt") return <ReceiptApp staffVisit={detail} />;
  if (["menu", "stock", "settings", "layout"].includes(page)) return <Admin {...props} />;
  return <Floor {...props} />;
}

export function Overlay({ title, children, close }: { title: string; children: React.ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog ref={ref} className="dialog stack" aria-label={title} onCancel={(event) => { event.preventDefault(); close(); }}><div className="actions spread"><h2>{title}</h2><button className="icon-button quiet" onClick={close} aria-label="Close dialog"><X size={20} /></button></div>{children}</dialog>;
}

function Floor({ state, actor, actions }: Props) {
  const [selected, setSelected] = useState("12");
  const [section, setSection] = useState("All sections");
  const [party, setParty] = useState(4);
  const [search, setSearch] = useState(false);
  const [overlay, setOverlay] = useState<"seat" | "chairs" | "join" | "move" | null>(null);
  const [group, setGroup] = useState<string[]>([]);
  const [from, setFrom] = useState("spare");
  const [destination, setDestination] = useState("12");
  const [chairs, setChairs] = useState(2);
  const tables = state.tables.filter((table) => !table.retired);
  const depictions = tables.filter((table) => section === "All sections" || table.section === section);
  const sections = [...new Set(tables.map((table) => table.section))];
  const focused = tables.find((table) => table.id === selected) ?? tables[0];
  const visit = focused && activeVisit(state, focused.id);
  const orders = visit ? ordersAt(state, visit.id) : [];
  const available = tables.filter((table) => table.status === "Available");
  const fits = available.filter((table) => table.liveSeats >= party).sort((left, right) => left.liveSeats - right.liveSeats);
  const paymentChecks = state.requests.filter((request) => request.kind === "Payment check" && request.status !== "Resolved").length;
  const loans = state.moves.filter((move) => !move.returned && (move.to === focused?.id || move.from === focused?.id));
  const selectedGroup = visit?.tables ?? [focused?.id];
  const groupCapacity = tables.filter((table) => group.includes(table.id)).reduce((total, table) => total + table.liveSeats, 0);
  const fromSeats = from === "spare" ? state.spare : tables.find((table) => table.id === from)?.liveSeats ?? 0;
  const receiving = tables.find((table) => table.id === destination);
  async function openVisit(ids: string[]) {
    if (await actions.send({ action: "seat", tables: ids, party })) { setSelected(ids[0]); setOverlay(null); setGroup([]); actions.setMessage("Visit opened. Share the join code with the party."); }
  }
  return <>
    <Heading title="Floor plan" subtitle="Main Dining Room & Veranda" actions={<>
      {actor.manager && <Link href="/counter/layout" className="button"><Pencil size={16} /> Edit floor plan</Link>}
      <button className="primary" onClick={() => { setSearch(true); document.getElementById("party-size")?.focus(); }}><Users size={17} /> Seat a party</button>
    </>} />
    <section className="floor-toolbar">
      <div className="toolbar-part"><FormField title="Party size"><input id="party-size" type="number" min={1} max={80} value={party} onChange={(event) => setParty(Number(event.target.value))} /></FormField><button className={search ? "selected" : ""} onClick={() => { setSearch(!search); if (fits[0]) setSelected(fits[0].id); }}><Search size={17} /> Find a table</button></div>
      <div className="toolbar-part"><button onClick={() => { setGroup([]); setOverlay("join"); }}><Grid2X2 size={16} /> Join tables</button><button onClick={() => { setDestination(focused?.id ?? "12"); setOverlay("chairs"); }}><Armchair size={17} /> Move chairs</button></div>
      {paymentChecks > 0 && <Link className="payment-warning" href="/counter/payments"><Bell size={16} /> {paymentChecks} payment {paymentChecks === 1 ? "check" : "checks"}</Link>}
    </section>
    <div className="floor-layout">
      <section className="floor-surface">
        <div className="floor-title"><div className="actions"><MapPin size={18} /><h2>Dining room map</h2></div><select value={section} onChange={(event) => setSection(event.target.value)} aria-label="Restaurant section"><option>All sections</option>{sections.map((name) => <option key={name}>{name}</option>)}</select></div>
        <div className="floor-summary"><span><strong>{available.length}</strong> available</span><span><strong>{tables.filter((table) => table.status === "Occupied").length}</strong> occupied</span><span><strong>{tables.filter((table) => table.status === "Needs cleaning").length}</strong> needs cleaning</span>{search && <span className="fit-message">{fits.length ? fits.length + " tables fit " + party : "No single table fits " + party}</span>}</div>
        <div className="map-wrap">
          {sections.filter((name) => section === "All sections" || name === section).map((name) => <div className={"map-zone " + (name === "Veranda" ? "veranda" : "")} key={name}>
            <span className="map-section">{name}</span>
            {name === "Main Dining Room" && <><span className="map-aisle">MAIN AISLE</span><span className="map-host">Host stand</span></>}
            {depictions.filter((table) => table.section === name).map((table) => {
              const seated = activeVisit(state, table.id);
              const mapStatus = seated?.phase === "Locked" ? "Awaiting payment" : table.status;
              const highlighted = selectedGroup.includes(table.id);
              return <button key={table.id} type="button" className={"map-table " + table.shape + (highlighted ? " focused" : "") + (search && fits.some((fit) => fit.id === table.id) ? " fits" : "")} data-status={mapStatus} aria-pressed={highlighted} style={{ left: table.x + "%", top: table.y + "%" }} onClick={() => setSelected(table.id)}>
                <span className="chair-marks" aria-hidden="true"><i /><i /></span><strong>{table.id}</strong><small>{table.liveSeats} seats{table.liveSeats !== table.seats && " (" + (table.liveSeats > table.seats ? "+" : "") + (table.liveSeats - table.seats) + ")"}</small><span>{mapStatus}</span>
              </button>;
            })}
          </div>)}
        </div>
        <div className="floor-legend">{["Available", "Occupied", "Awaiting payment", "Needs cleaning", "Out of service"].map((label) => <Badge key={label}>{label}</Badge>)}</div>
      </section>
      <aside className="panel selection-panel">
        {focused ? <>
          <div className="actions spread"><h2>{visit ? visitLabel(state, visit) : focused.label}</h2><Badge>{visit?.phase === "Locked" ? "Awaiting payment" : focused.status}</Badge></div>
          <p className="muted">{focused.section}</p>
          <div className="detail-grid"><div><small>Live seats</small><strong>{visit ? tables.filter((table) => visit.tables.includes(table.id)).reduce((sum, table) => sum + table.liveSeats, 0) : focused.liveSeats}</strong></div><div><small>{visit ? "Guests seated" : "Default seats"}</small><strong>{visit?.party ?? focused.seats}</strong></div></div>
          {visit ? <div className="stack">
            <div className="list-row"><span><Clock3 size={15} /> Opened {time(visit.opened)}</span><strong>{visit.waiter}</strong></div>
            {visit.phase === "Open" && <section className="code-card"><small>Guest join code</small><strong>{visit.codeExpires > Date.now() ? visit.code.replace(/^(\d{3})(\d{3})$/, "$1 $2") : "Expired"}</strong><span>Scan the QR sticker on the table.</span><button className="quiet" onClick={() => actions.send({ action: "reissue", visitId: visit.id })}><RotateCcw size={14} /> New code</button></section>}
            <div className="list-row"><span>Order rounds</span><strong>{orders.length}</strong></div>
            <div className="list-row total"><span>Table bill</span><strong>{money(totalAt(state, visit))}</strong></div>
            <Link className="button primary" href={visit.phase === "Locked" ? "/counter/payments?visit=" + visit.id : "/counter/orders?visit=" + visit.id}>{visit.phase === "Locked" ? "Review payment" : "View orders"}</Link>
            {visit.phase === "Open" && <button onClick={() => { setGroup([]); setOverlay("move"); }}>Move visit</button>}
          </div> : <div className="stack">
            <p>{focused.status === "Available" ? "Ready for a new party." : "Update the physical table status before seating another party."}</p>
            {focused.status === "Available" ? <button className="primary" onClick={() => setOverlay("seat")}><CirclePlus size={17} /> Open visit</button> : <button onClick={() => actions.send({ action: "tableStatus", tableId: focused.id, status: "Available" })}>Mark available</button>}
            {focused.status !== "Out of service" && <button className="quiet" onClick={() => actions.send({ action: "tableStatus", tableId: focused.id, status: "Out of service" })}>Mark out of service</button>}
          </div>}
          {loans.length > 0 && <section className="chair-loans stack"><h3>Chair moves</h3>{loans.map((move) => <div className="stack" key={move.id}><small>{move.count} from {move.from === "spare" ? "spare chairs" : "Table " + move.from} to Table {move.to}</small><button className="quiet" onClick={() => { if (window.confirm("Have the chairs physically been returned?")) actions.send({ action: "returnChairs", moveId: move.id }); }}>Record chair return</button></div>)}</section>}
          <Link className="text-button" target="_blank" href={"/t/" + focused.id + "/menu"}><ExternalLink size={14} /> Open guest menu</Link>
        </> : <Empty>Add tables in the floor-plan editor.</Empty>}
      </aside>
    </div>
    {overlay && <Overlay title={overlay === "chairs" ? "Move chairs" : overlay === "join" ? "Join tables for one party" : overlay === "move" ? "Move visit" : "Open visit"} close={() => setOverlay(null)}>
      {overlay === "chairs" ? <form className="stack" onSubmit={async (event) => { event.preventDefault(); if (await actions.send({ action: "moveChairs", from, to: destination, count: chairs })) { setOverlay(null); actions.setMessage("Live seat counts updated."); } }}>
        <FormField title="Move from"><select value={from} onChange={(event) => setFrom(event.target.value)}><option value="spare">Spare chairs · {state.spare}</option>{available.map((table) => <option key={table.id} value={table.id}>{table.label} · {table.liveSeats} live seats</option>)}</select></FormField>
        <FormField title="Move to"><select value={destination} onChange={(event) => setDestination(event.target.value)}>{tables.map((table) => <option key={table.id} value={table.id}>{table.label} · {table.liveSeats} live seats</option>)}</select></FormField>
        <FormField title="Number of chairs"><input type="number" min={1} max={20} value={chairs} onChange={(event) => setChairs(Number(event.target.value))} required /></FormField>
        <div className="detail-grid"><div><small>Source after move</small><strong>{fromSeats} → {fromSeats - chairs}</strong></div><div><small>Destination after move</small><strong>{receiving?.liveSeats ?? 0} → {(receiving?.liveSeats ?? 0) + chairs}</strong></div></div>
        <button className="primary" disabled={actions.pending || chairs < 1 || chairs > fromSeats || from === destination || (receiving?.liveSeats ?? 0) + chairs > (receiving?.maximum ?? 0)}><ArrowRightLeft size={17} /> Record move</button>
      </form> : <form className="stack" onSubmit={async (event) => {
        event.preventDefault();
        if (overlay === "move" && visit) {
          if (await actions.send({ action: "moveVisit", visitId: visit.id, tables: group })) { setSelected(group[0]); setOverlay(null); }
        } else await openVisit(overlay === "seat" ? [focused.id] : group);
      }}>
        {overlay === "seat" ? <p>{focused.label} · {focused.liveSeats} live seats</p> : <div className="choice-list">{available.map((item) => <label className="radio-line" key={item.id}><input type="checkbox" checked={group.includes(item.id)} onChange={() => setGroup((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id])} />{item.label}<small>{item.liveSeats} seats</small></label>)}</div>}
        {overlay !== "move" && <FormField title="Party size"><input type="number" min={1} max={80} value={party} onChange={(event) => setParty(Number(event.target.value))} required /></FormField>}
        {overlay !== "seat" && <p>{groupCapacity} live seats selected. {overlay === "join" && "The tables share one visit and one bill."}</p>}
        <button className="primary" disabled={actions.pending || (overlay === "seat" ? focused.liveSeats < party : groupCapacity < (overlay === "move" ? visit?.party ?? 1 : party) || !group.length)}>{overlay === "move" ? "Confirm move" : "Open visit"}</button>
      </form>}
      {actions.error && <p className="dialog-error" role="alert">{actions.error}</p>}
    </Overlay>}
  </>;
}

function CounterOrders({ state, actor, actions }: Props) {
  const [selected, setSelected] = useState(() => typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("visit") ?? "" : "");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [reason, setReason] = useState("");
  const [voidLine, setVoidLine] = useState<{ orderId: string; lineId: string } | null>(null);
  const [discount, setDiscount] = useState(false);
  const [amount, setAmount] = useState("");
  const orders = [...state.orders].reverse().filter((order) => {
    const visit = state.visits.find((entry) => entry.id === order.visitId);
    return (filter === "All" || order.lines.some((line) => line.status === filter)) && (order.id + " " + (visit ? visitLabel(state, visit) : "")).toLowerCase().includes(search.toLowerCase());
  });
  const visit = state.visits.find((item) => item.id === selected) ?? state.visits.find((item) => item.id === orders[0]?.visitId);
  return <><Heading title="Orders" subtitle="Track preparation, pickup, and service across every visit." />
    <div className="split"><section className="panel stack"><div className="search-input"><Search size={17} /><input placeholder="Search table or order" value={search} onChange={(event) => setSearch(event.target.value)} /></div><div className="chips">{["All", "New", "Preparing", "Ready", "Served", "Voided"].map((item) => <button className={item === filter ? "selected" : ""} key={item} onClick={() => setFilter(item)}>{item}</button>)}</div>
      {orders.length === 0 ? <Empty>Accepted guest and waiter orders appear here.</Empty> : <div>{orders.map((order) => { const current = state.visits.find((item) => item.id === order.visitId); return <button className={"queue-row " + (visit?.id === order.visitId ? "chosen" : "")} key={order.id} onClick={() => setSelected(order.visitId)}><span><strong>{current ? visitLabel(state, current) : order.id}</strong><small>{order.id} · {order.source} · {time(order.created)}</small></span><span className="actions">{[...new Set(order.lines.map((line) => line.status))].map((status) => <Badge key={status}>{status}</Badge>)}</span></button>; })}</div>}
    </section><aside className="panel stack">{visit ? <><div className="actions spread"><h2>{visitLabel(state, visit)}</h2><Badge>{visit.phase}</Badge></div><small>{visit.party} guests · {visit.waiter}</small>
      {ordersAt(state, visit.id).map((order) => <section className="stack order-group" key={order.id}><div className="actions spread"><h3>{order.id}</h3><small>{time(order.created)}</small></div>{order.lines.map((line) => <div className="list-row" key={line.id}><div><strong>{line.quantity} × {line.name}</strong><LineOptions line={line} /><small>{line.station}</small></div><div className="stack end"><Badge>{line.status}</Badge>{actor.manager && visit.phase === "Open" && line.status !== "Voided" && <button className="quiet mini" onClick={() => { setReason(""); setVoidLine({ orderId: order.id, lineId: line.id }); }}>Void</button>}</div></div>)}</section>)}
      <div className="list-row total"><strong>Table bill</strong><strong>{money(totalAt(state, visit))}</strong></div>{actor.manager && visit.phase === "Open" && <button onClick={() => { setReason(""); setAmount(""); setDiscount(true); }}>Approve discount</button>}
    </> : <Empty>Select an order to see its visit.</Empty>}</aside></div>
    {(voidLine || discount) && visit && <Overlay title={voidLine ? "Approve item void" : "Approve bill discount"} close={() => { setVoidLine(null); setDiscount(false); }}><form className="stack" onSubmit={async (event) => { event.preventDefault(); const result = voidLine ? await actions.send({ action: "void", ...voidLine, reason }) : await actions.send({ action: "discount", visitId: visit.id, reason, amount: Math.round(Number(amount) * 100) }); if (result) { setVoidLine(null); setDiscount(false); } }}>
      <p>{visitLabel(state, visit)} · {money(totalAt(state, visit))}</p>{discount && <FormField title="Discount in rupees"><input type="number" step="0.01" min="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required /></FormField>}<FormField title="Reason"><textarea value={reason} onChange={(event) => setReason(event.target.value)} required /></FormField><button className="primary" disabled={actions.pending}>Approve {voidLine ? "void" : "discount"}</button>{actions.error && <p className="dialog-error">{actions.error}</p>}</form></Overlay>}
  </>;
}

function CounterPayments({ state, actor, actions }: Props) {
  const [selected, setSelected] = useState(() => typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("visit") ?? "" : "");
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("UPI");
  const [attempt, setAttempt] = useState("");
  const [reference, setReference] = useState("");
  const [verified, setVerified] = useState(false);
  const [release, setRelease] = useState(false);
  const [departed, setDeparted] = useState(false);
  const [reason, setReason] = useState("");
  const [owner, setOwner] = useState("");
  const [refund, setRefund] = useState("");
  const [refundMethod, setRefundMethod] = useState("Original UPI");
  const [refundReference, setRefundReference] = useState("");
  const rows = [...state.visits].reverse().filter((visit) => visit.phase !== "Open").filter((visit) => {
    const payments = paymentsAt(state, visit.id);
    const paid = paidAt(state, visit.id);
    return (filter === "All" || (filter === "Paid" && paid) || (filter === "Unpaid" && !paid) || (filter === "Refund review" && payments.some((entry) => entry.status === "Excess"))) && (visitLabel(state, visit) + " " + shortBill(visit.id) + " " + payments.map((entry) => entry.reference).join(" ")).toLowerCase().includes(search.toLowerCase());
  });
  const visit = state.visits.find((item) => item.id === selected && item.phase !== "Open") ?? rows[0];
  const payments = visit ? paymentsAt(state, visit.id) : [];
  const paid = visit ? paidAt(state, visit.id) : false;
  const pending = payments.filter((payment) => payment.status === "Pending");
  const excess = payments.filter((payment) => payment.status === "Excess");
  const label = visit ? visitLabel(state, visit) : "";
  return <><Heading title="Payments" subtitle="Verify payments, close visits, and reconcile duplicate collections." />
    <div className="split"><section className="panel stack"><div className="search-input"><Search size={17} /><input placeholder="Search bill, table or reference" value={search} onChange={(event) => setSearch(event.target.value)} /></div><div className="chips">{["All", "Unpaid", "Refund review", "Paid"].map((name) => <button key={name} className={filter === name ? "selected" : ""} onClick={() => setFilter(name)}>{name}</button>)}</div>
      {rows.length ? rows.map((item) => <button className={"queue-row " + (item.id === visit?.id ? "chosen" : "")} key={item.id} onClick={() => { setSelected(item.id); setAttempt(""); setReference(""); setVerified(false); }}><span><strong>{visitLabel(state, item)}</strong><small>{shortBill(item.id)} · {item.phase === "Released pending" ? "Table released" : item.phase}</small></span><span className="stack end"><strong>{money(totalAt(state, item))}</strong><Badge>{paidAt(state, item.id) ? paymentsAt(state, item.id).some((p) => p.status === "Excess") ? "Refund review" : "Paid" : "Awaiting payment"}</Badge></span></button>) : <Empty>Finalized table bills will appear here.</Empty>}
    </section><aside className="panel stack">{visit ? <>
      <div className="actions spread"><h2>{label}</h2><Badge>{paid ? "Paid" : "Awaiting verification"}</Badge></div><small>Bill {shortBill(visit.id)}</small>
      <div className="payment-total"><small>{paid ? "Paid bill" : "Finalized amount due"}</small><strong>{money(totalAt(state, visit))}</strong><span>{visit.phase}{visit.releaseOwner && " · Follow-up " + visit.releaseOwner}</span></div>
      {payments.map((payment) => <div className="list-row" key={payment.id}><div><strong>{payment.method} · {money(payment.amount)}</strong><small>{payment.reference || "Reference pending"} · {time(payment.created)}</small></div><div className="stack end"><Badge>{payment.status}</Badge>{payment.status === "Pending" && <button className="quiet mini" onClick={() => actions.send({ action: "failPayment", paymentId: payment.id })}>Mark failed</button>}{payment.status === "Excess" && actor.manager && <button className="mini" onClick={() => setRefund(payment.id)}>Review refund</button>}</div></div>)}
      {(!paid || pending.length > 0) && <form className="stack" onSubmit={async (event) => { event.preventDefault(); const saved = await actions.send({ action: "confirmPayment", visitId: visit.id, amount: totalAt(state, visit), method, reference, attemptId: attempt || undefined }); if (saved) { setVerified(false); setReference(""); setAttempt(""); actions.setMessage(saved.status === "Excess" ? "Duplicate credit recorded for refund review." : "Payment verified."); } }}>
        <h3>{paid ? "Match late incoming credit" : "Record confirmed payment"}</h3>
        {!paid && visit.phase === "Locked" && !pending.some((payment) => payment.method === "UPI") && <button type="button" className="quiet" disabled={actions.pending} onClick={async () => { const result = await actions.send({ action: "startPayment", visitId: visit.id, method: "UPI", replacement: pending.length > 0 }); if (result) actions.setMessage("UPI attempt recorded for verification."); }}>Record pending UPI</button>}
        {pending.length > 0 && <FormField title="Payment attempt"><select value={attempt} onChange={(event) => { setAttempt(event.target.value); const attempt = pending.find((item) => item.id === event.target.value); if (attempt) setMethod(attempt.method); }}><option value="">New or replacement payment</option>{pending.map((item) => <option key={item.id} value={item.id}>{item.method} · {time(item.created)}</option>)}</select></FormField>}
        <FormField title="Method"><select value={method} disabled={Boolean(attempt)} onChange={(event) => setMethod(event.target.value as PaymentMethod)}><option>UPI</option><option>Card</option><option>Cash</option></select></FormField>
        <FormField title={method === "Cash" ? "Cash receipt or drawer reference" : "Verified transaction reference"}><input value={reference} onChange={(event) => setReference(event.target.value)} required /></FormField>
        <label className="radio-line"><input type="checkbox" checked={verified} onChange={(event) => setVerified(event.target.checked)} /> Verified the full amount on the merchant account, terminal, or cash drawer</label>
        <button className="primary" disabled={!verified || !reference || actions.pending}>Confirm payment</button>
      </form>}
      {paid && <div className="actions"><Link className="button" href={"/counter/receipt/" + visit.id}>View receipt</Link>{visit.phase === "Locked" && <button className="primary" onClick={() => actions.send({ action: "close", visitId: visit.id })}>Close paid visit</button>}</div>}
      {actor.manager && !paid && visit.phase === "Locked" && pending.some((item) => item.method === "UPI") && <button onClick={() => setRelease(true)}>Release table with payment pending</button>}
      {excess.length > 0 && <p className="muted">Verified excess awaiting refund · {money(excess.reduce((n, item) => n + item.amount, 0))}</p>}
    </> : <Empty>Select a bill to review payments.</Empty>}</aside></div>
    {release && visit && <Overlay title="Release table with payment pending" close={() => setRelease(false)}><form className="stack" onSubmit={async (event) => { event.preventDefault(); if (await actions.send({ action: "release", visitId: visit.id, departed, reason, owner })) setRelease(false); }}>
      <p>{label} goes to Needs cleaning. {money(totalAt(state, visit))} remains pending in reconciliation.</p><label className="radio-line"><input type="checkbox" checked={departed} onChange={(event) => setDeparted(event.target.checked)} /> The party has left and could not make a replacement payment.</label><FormField title="Reason"><textarea value={reason} onChange={(event) => setReason(event.target.value)} required /></FormField><FormField title="Follow-up owner"><input value={owner} onChange={(event) => setOwner(event.target.value)} required /></FormField><button className="primary" disabled={!departed || !reason || !owner || actions.pending}>Release table and keep bill pending</button>{actions.error && <p className="dialog-error">{actions.error}</p>}</form></Overlay>}
    {refund && <Overlay title="Record duplicate payment refund" close={() => setRefund("")}><form className="stack" onSubmit={async (event) => { event.preventDefault(); if (await actions.send({ action: "refund", paymentId: refund, method: refundMethod, reference: refundReference })) setRefund(""); }}>
      <p>Verify both original payments and issue the refund using the merchant’s supported method before recording it here.</p><FormField title="Refund method"><input value={refundMethod} onChange={(event) => setRefundMethod(event.target.value)} required /></FormField><FormField title="Refund reference"><input value={refundReference} onChange={(event) => setRefundReference(event.target.value)} required /></FormField><button className="primary" disabled={actions.pending}>Record completed refund</button>{actions.error && <p className="dialog-error">{actions.error}</p>}</form></Overlay>}
  </>;
}

function Report({ state }: { state: Service }) {
  const [date, setDate] = useState(() => { const local = new Date(); local.setMinutes(local.getMinutes() - local.getTimezoneOffset()); return local.toISOString().slice(0, 10); });
  const begin = new Date(date + "T00:00:00").getTime();
  const end = new Date(date + "T23:59:59.999").getTime();
  const events = state.audit.filter((entry) => entry.created >= begin && entry.created <= end);
  const payments = state.payments.filter((payment) => (payment.confirmed ?? payment.created) >= begin && (payment.confirmed ?? payment.created) <= end);
  const unpaid = state.visits.filter((visit) => ["Locked", "Released pending"].includes(visit.phase) && !paidAt(state, visit.id));
  const sum = (items: { amount?: number }[]) => items.reduce((total, item) => total + (item.amount ?? 0), 0);
  const applied = payments.filter((payment) => payment.status === "Applied");
  return <><Heading title="Shift reconciliation" subtitle="Compare confirmed collections, unpaid bills, and adjustments." actions={<input aria-label="Report date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />} />
    <div className="report-metrics">{(["UPI", "Card", "Cash"] as const).map((method) => <div className="panel" key={method}><small>{method} collected</small><strong>{money(sum(applied.filter((item) => item.method === method)))}</strong></div>)}<div className="panel"><small>Settled sales</small><strong>{money(sum(applied))}</strong></div></div>
    <div className="split"><section className="panel stack"><h2>Open follow-up</h2>{unpaid.length ? unpaid.map((visit) => <Link className="list-row" href={"/counter/payments?visit=" + visit.id} key={visit.id}><span><strong>{visitLabel(state, visit)}</strong><small>{visit.releaseOwner ?? "Awaiting verification"}</small></span><strong>{money(totalAt(state, visit))}</strong></Link>) : <Empty>No finalized bills are outstanding.</Empty>}
    {state.payments.filter((payment) => payment.status === "Excess" || (payment.status === "Pending" && paidAt(state, payment.visitId))).map((item) => <Link className="list-row" key={item.id} href={"/counter/payments?visit=" + item.visitId}><span><Badge>{item.status === "Excess" ? "Refund review" : "Pending on paid bill"}</Badge><small>{shortBill(item.visitId)} · {item.method}</small></span><strong>{money(item.amount)}</strong></Link>)}</section>
    <section className="panel stack"><h2>Adjustments and refunds</h2>{events.filter((item) => ["Void", "Discount", "Refund", "Excess payment", "Released pending visit"].includes(item.action)).length === 0 && <Empty>No adjustments recorded for this date.</Empty>}{events.filter((item) => ["Void", "Discount", "Refund", "Excess payment", "Released pending visit"].includes(item.action)).map((item) => <div className="list-row" key={item.id}><span><strong>{item.action}</strong><small>{item.detail} · {item.actor}</small></span><strong>{item.amount !== undefined ? money(item.amount) : time(item.created)}</strong></div>)}</section></div>
  </>;
}
