"use client";

import { useState } from "react";
import Link from "next/link";
import { Archive, Check, CirclePlus, Package, Pencil, Printer, Save } from "lucide-react";
import { available } from "@/lib/view-model";
import type { Actor, MenuItem, Profile, Service, Staff, Table } from "@/lib/service";
import { Badge, Empty, FormField, Heading, money, useActions } from "./common";
import { staffUsernamePattern } from "@/lib/staff-identity";

type Props = { state: Service; actor: Actor; page: string; detail?: string; actions: ReturnType<typeof useActions> };
const blankItem = (): MenuItem => ({ id: "", name: "", description: "", category: "Starters", price: 0, available: true, station: "Hot kitchen", stock: null });
const blankDrink = (): MenuItem => ({ ...blankItem(), category: "Beverages", station: "Counter", stock: 0 });
const blankTable = (): Table => ({ id: "", label: "", section: "Main Dining Room", seats: 4, liveSeats: 4, maximum: 4, x: 50, y: 50, shape: "square", status: "Available" });
const blankStaff = (): Staff => ({ id: "", name: "", username: "", role: "waiter", manager: false, active: true });

export function Admin(props: Props) {
  if (props.page === "layout") return <LayoutEditor {...props} />;
  if (props.page === "stock") return <Stock {...props} />;
  if (props.page === "menu") return <MenuEditor key={props.detail} {...props} />;
  if (props.detail === "staff") return <StaffSettings {...props} />;
  return <Settings {...props} />;
}

function options(text: string) {
  return text.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
    const [name, amount] = line.split("|");
    return { name: name.trim(), price: Math.round(Number(amount) * 100) };
  });
}
function optionText(list: MenuItem["sizes"]) {
  return (list ?? []).map((option) => option.name + " | " + option.price / 100).join("\n");
}

function MenuEditor({ state, actor, actions, detail }: Props) {
  const addingDrink = detail === "new-drink";
  const [selected, setSelected] = useState(addingDrink ? "" : state.menu[0]?.id ?? "");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<MenuItem>(addingDrink ? blankDrink() : state.drafts[selected] ?? state.menu[0] ?? blankItem());
  const [sizes, setSizes] = useState(optionText(draft.sizes));
  const [choices, setChoices] = useState(draft.choices?.join("\n") ?? "");
  const [extras, setExtras] = useState(optionText(draft.extras));
  function select(item: MenuItem) {
    const values = state.drafts[item.id] ?? item;
    setSelected(item.id); setDraft(values); setSizes(optionText(values.sizes)); setChoices(values.choices?.join("\n") ?? ""); setExtras(optionText(values.extras));
  }
  const live = state.menu.find((item) => item.id === selected);
  const filtered = state.menu.filter((item) => (item.name + " " + item.category).toLowerCase().includes(search.toLowerCase()));
  const change = <K extends keyof MenuItem>(field: K, value: MenuItem[K]) => setDraft((previous) => ({ ...previous, [field]: value }));
  async function save(publish: boolean) {
    const id = draft.id || draft.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const saved = await actions.send({ action: "draft", create: !draft.id, item: { ...draft, id, sizes: options(sizes), choices: choices.split("\n").map((line) => line.trim()).filter(Boolean), extras: options(extras) } });
    if (saved) {
      setSelected(id);
      setDraft(saved);
      if (publish && await actions.send({ action: "publish", itemId: id })) actions.setMessage("Menu changes published.");
      else if (!publish) actions.setMessage("Draft saved. The guest menu has not changed.");
    }
  }
  const published = state.menu.filter((item) => !item.archived);
  const featured = published.find((item) => item.id === state.profile.featuredItemId);
  return <><Heading title="Menu Management" subtitle="Manage dishes, drink availability, options, and published prices." actions={<><Link className="button" href="/counter/stock"><Package size={17} /> Drink stock</Link>{actor.manager && <button className="primary" onClick={() => select(blankItem())}><CirclePlus size={17} /> Add menu item</button>}</>} />
    <div className="split"><section className="panel stack">{actor.manager && <form key={featured?.id ?? ""} className="soft-panel stack" onSubmit={async (event) => {
      event.preventDefault();
      const featuredItemId = String(new FormData(event.currentTarget).get("featured") ?? "");
      if (await actions.send({ action: "profile", profile: { featuredItemId } })) actions.setMessage("Guest menu banner saved.");
    }}>
      <FormField title="Featured dish" hint="Choose what appears above the guest menu."><select name="featured" defaultValue={featured?.id ?? ""}><option value="">No featured dish</option>{published.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></FormField>
      <button disabled={actions.pending}>Save featured dish</button>
    </form>}<input placeholder="Search menu or category" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search menu" />
      {filtered.map((item) => <button className={"queue-row " + (item.id === selected ? "chosen" : "")} key={item.id} onClick={() => select(item)}><span><strong>{item.name}</strong><small>{item.category} · {item.station} · {money(item.price)}</small></span><span className="stack end"><Badge>{item.archived ? "Archived" : available(item) ? "Available" : "Sold out"}</Badge>{item.stock !== null && <small>{item.stock} in stock</small>}</span></button>)}
    </section><section className="panel stack"><div className="actions spread"><h2>{draft.name || (draft.stock === null ? "New menu item" : "New packaged drink")}</h2>{state.drafts[selected] && <Badge tone="amber">Unpublished draft</Badge>}</div>
      {live && <div className="list-row"><span>Live availability</span>{live.stock === null ? <button onClick={() => actions.send({ action: "availability", itemId: live.id, available: !live.available })}>{live.available ? "Mark sold out" : "Restore availability"}</button> : <Link className="button" href="/counter/stock">Adjust stock</Link>}</div>}
      {actor.manager ? <form className="stack" onSubmit={(event) => { event.preventDefault(); save(false); }}>
        <FormField title="Name"><input value={draft.name} onChange={(event) => change("name", event.target.value)} required /></FormField>
        <FormField title="Description"><textarea value={draft.description} onChange={(event) => change("description", event.target.value)} rows={2} /></FormField>
        <div className="form-grid"><FormField title="Category"><input value={draft.category} onChange={(event) => change("category", event.target.value)} required /></FormField><FormField title="Prep destination"><input value={draft.station} onChange={(event) => change("station", event.target.value)} required /></FormField></div>
        <FormField title="Price in rupees"><input type="number" min="0" step="0.01" value={draft.price / 100} onChange={(event) => change("price", Math.round(Number(event.target.value) * 100))} required /></FormField>
        <FormField title="Sizes" hint="One per line, for example Half | 220"><textarea rows={2} value={sizes} onChange={(event) => setSizes(event.target.value)} /></FormField>
        <FormField title="Choices" hint="One per line, for example Mild"><textarea rows={2} value={choices} onChange={(event) => setChoices(event.target.value)} /></FormField>
        <FormField title="Paid extras" hint="One per line, for example Extra dip | 40"><textarea rows={2} value={extras} onChange={(event) => setExtras(event.target.value)} /></FormField>
        <label className="radio-line"><input type="checkbox" checked={Boolean(draft.vegetarian)} onChange={(event) => change("vegetarian", event.target.checked)} /> Vegetarian</label>
        <div className="actions"><button disabled={actions.pending}><Save size={16} /> Save draft</button><button className="primary" type="button" disabled={actions.pending || !draft.name} onClick={() => save(true)}>Publish changes</button>{live && <button className="quiet" type="button" onClick={() => change("archived", !draft.archived)}><Archive size={16} /> {draft.archived ? "Restore in draft" : "Archive in draft"}</button>}</div>
        <small>Accepted orders keep their original prices and options.</small>
      </form> : <p>Ask a Counter manager to change prices or publish menu edits.</p>}
    </section></div>
  </>;
}

function Stock({ state, actor, actions }: Props) {
  const items = state.menu.filter((item) => item.stock !== null && !item.archived);
  const [selected, setSelected] = useState(items[0]?.id ?? "");
  const [kind, setKind] = useState("Restock");
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState("");
  const [returned, setReturned] = useState("");
  const [received, setReceived] = useState(false);
  const item = items.find((entry) => entry.id === selected) ?? items[0];
  const returns = state.orders.flatMap((order) => order.lines).filter((line) => line.itemId === item?.id && line.status === "Voided" && !state.audit.some((event) => event.action === "Stock return" && event.detail.startsWith(line.id + " · ")));
  const chosen = returns.find((line) => line.id === returned);
  const current = item?.stock ?? 0;
  const delta = kind === "Correct count" ? quantity - current : kind === "Return from voided order" ? chosen?.quantity ?? 0 : quantity;
  return <><Heading title="Packaged Drink Stock" subtitle="Record restocks, correct quantities, and return unopened drinks." actions={<><Link className="button" href="/counter/menu">Back to menu</Link>{actor.manager && <Link className="button primary" href="/counter/menu/new-drink"><CirclePlus size={17} /> Add packaged drink</Link>}</>} />
    <div className="split"><section className="panel stack">{items.length ? items.map((drink) => <button className={"queue-row " + (drink.id === item?.id ? "chosen" : "")} key={drink.id} onClick={() => { setSelected(drink.id); setReturned(""); setReceived(false); }}><span><strong>{drink.name}</strong><small>{drink.stock} units</small></span><Badge>{available(drink) ? "Available" : "Sold out"}</Badge></button>) : <Empty>No packaged drinks have been published.</Empty>}</section>
    <section className="panel stack">{item ? <><h2>{item.name}</h2><div className="detail-grid"><div><small>Current count</small><strong>{current}</strong></div><div><small>After adjustment</small><strong>{current + delta}</strong></div></div>
      <form className="stack" onSubmit={async (event) => { event.preventDefault(); if (await actions.send({ action: "stock", itemId: item.id, delta, reason: reason || kind, lineId: kind === "Return from voided order" ? returned : undefined })) { setReason(""); setReturned(""); setReceived(false); actions.setMessage("Stock count updated."); } }}>
        <FormField title="Adjustment type"><select value={kind} onChange={(event) => setKind(event.target.value)}><option>Restock</option><option>Correct count</option><option>Return from voided order</option></select></FormField>
        {kind === "Return from voided order" ? <><FormField title="Voided line"><select value={returned} onChange={(event) => setReturned(event.target.value)} required><option value="">Select a voided drink</option>{returns.map((line) => <option key={line.id} value={line.id}>{line.quantity} × {line.name}</option>)}</select></FormField><label className="radio-line"><input type="checkbox" checked={received} onChange={(event) => setReceived(event.target.checked)} /> The unopened drink was physically returned.</label></> : <FormField title={kind === "Restock" ? "Units received" : "Actual count"}><input type="number" min={kind === "Restock" ? 1 : 0} max={9999} value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} required /></FormField>}
        <FormField title="Reason"><input value={reason} onChange={(event) => setReason(event.target.value)} placeholder={kind} /></FormField><button className="primary" disabled={actions.pending || (kind === "Return from voided order" && (!received || !chosen))}>Record adjustment</button>
      </form><h3>Recent stock activity</h3>{state.audit.filter((entry) => entry.action.startsWith("Stock")).slice(-5).reverse().map((entry) => <div className="list-row" key={entry.id}><span>{entry.action}<small>{entry.detail}</small></span>{entry.actor}</div>)}</> : <Empty>Select a packaged drink.</Empty>}</section></div>
  </>;
}

function LayoutEditor({ state, actor, actions }: Props) {
  const [item, setItem] = useState<Table>(state.tables[0] ?? blankTable());
  const [adding, setAdding] = useState(state.tables.length === 0);
  const [draft, setDraft] = useState(false);
  if (!actor.manager) return <><Heading title="Edit Floor Plan" /><Empty>Manager permission is required.</Empty></>;
  const selected = adding ? undefined : state.tables.find((table) => table.id === item.id);
  const conflict = Boolean(selected && state.moves.some((move) => !move.returned && [move.from, move.to].includes(item.id)) && (item.seats !== selected.seats || item.retired));
  function change<K extends keyof Table>(field: K, value: Table[K]) { setItem((previous) => ({ ...previous, [field]: value })); setDraft(true); }
  function select(table: Table) {
    setItem(table);
    setAdding(false);
    setDraft(false);
  }
  return <><Heading title="Edit Floor Plan" subtitle="Edit the saved layout. Temporary chair moves stay on the live floor plan." actions={<><Link className="button" href="/counter">Live floor plan</Link><button className="primary" onClick={() => { setItem(blankTable()); setAdding(true); setDraft(true); }}><CirclePlus size={17} /> Add table</button></>} />
    <div className="split"><section className="panel stack"><h2>Saved layout</h2><div className="map-zone editor-zone">{state.tables.filter((table) => !table.retired && table.section === item.section).map((table) => <button className={"map-table " + table.shape + (table.id === selected?.id ? " focused" : "")} style={{ left: (table.id === selected?.id ? item.x : table.x) + "%", top: (table.id === selected?.id ? item.y : table.y) + "%" }} key={table.id} onClick={() => select(table)}><strong>{table.id}</strong><small>{table.seats} seats</small></button>)}</div><div className="chips">{state.tables.filter((table) => !table.retired).map((table) => <button key={table.id} onClick={() => select(table)} className={table.id === selected?.id ? "selected" : ""}>{table.label}</button>)}</div></section>
    <section className="panel stack"><h2>{item.label || "New table"}</h2>
      <form className="stack" onSubmit={async (event) => {
        event.preventDefault();
        const saved = await actions.send({ action: "layout", table: item, create: adding });
        if (saved) {
          select(saved);
          actions.setMessage("Layout published.");
        }
      }}>
        <div className="form-grid"><FormField title="Table ID" hint={adding ? "Up to 20 letters, numbers, or hyphens. Spaces become hyphens." : undefined}><input value={item.id} disabled={!adding} onChange={(event) => change("id", event.target.value)} required pattern="(?:[A-Za-z0-9 ]|-)+" placeholder="Table 1" spellCheck={false} /></FormField><FormField title="Display label"><input value={item.label} onChange={(event) => change("label", event.target.value)} required /></FormField></div>
        <div className="form-grid"><FormField title="Section"><input value={item.section} onChange={(event) => change("section", event.target.value)} required /></FormField><FormField title="Shape"><select value={item.shape} onChange={(event) => change("shape", event.target.value as Table["shape"])}><option>round</option><option>square</option><option>booth</option></select></FormField></div>
        <div className="form-grid"><FormField title="Default seats"><input type="number" min={1} max={40} value={item.seats} onChange={(event) => change("seats", Number(event.target.value))} required /></FormField><FormField title="Maximum seats"><input type="number" min={item.seats} max={50} value={item.maximum} onChange={(event) => change("maximum", Number(event.target.value))} required /></FormField></div>
        <div className="form-grid"><FormField title="Horizontal position"><input type="range" min={5} max={95} value={item.x} onChange={(event) => change("x", Number(event.target.value))} /></FormField><FormField title="Vertical position"><input type="range" min={5} max={95} value={item.y} onChange={(event) => change("y", Number(event.target.value))} /></FormField></div>
        {selected && <div className="list-row"><span>Live seats</span><strong>{selected.liveSeats}</strong></div>}
        {conflict && <div className="alert amber">Resolve the existing chair move on the live floor plan before publishing.</div>}
        {selected && <label className="radio-line"><input type="checkbox" checked={Boolean(item.retired)} onChange={(event) => change("retired", event.target.checked)} /> Retire this table</label>}
        <div className="actions"><button className="primary" disabled={!draft || conflict || actions.pending}>Publish layout</button>{selected && <a className="button" href={"/api/qr?table=" + selected.id} target="_blank" rel="noreferrer"><Printer size={16} /> Reprint table QR</a>}</div>
      </form></section></div></>;
}

function SettingsNav({ tab }: { tab?: string }) {
  return <nav className="chips settings-tabs">{[{ href: "/counter/settings", label: "Restaurant profile", key: "" }, { href: "/counter/settings/staff", label: "Staff", key: "staff" }, { href: "/counter/layout", label: "Floor plan", key: "layout" }, { href: "/counter/settings/upi", label: "Payments", key: "upi" }].map((item) => <Link className={"button " + ((tab ?? "") === item.key ? "selected" : "")} href={item.href} key={item.key}>{item.label}</Link>)}</nav>;
}
function Settings({ state, actor, detail, actions }: Props) {
  const [draft, setDraft] = useState<Profile>(state.profile);
  const upi = detail === "upi";
  const fields: { name: keyof Profile; label: string }[] = upi ? [{ name: "merchantName", label: "Merchant display name" }, { name: "upiId", label: "Merchant UPI ID" }] : [{ name: "name", label: "Restaurant display name" }, { name: "location", label: "Location" }, { name: "description", label: "Guest menu description" }, { name: "address", label: "Restaurant address" }, { name: "contact", label: "Contact" }, { name: "footer", label: "Receipt footer" }];
  return <><Heading title={upi ? "Merchant UPI Settings" : "Restaurant Profile"} subtitle={upi ? "Set where guests pay and how the Counter checks it." : "Configure the details guests see on menus and receipts."} /><SettingsNav tab={detail} />
    <div className="split"><section className="panel"><form className="stack" onSubmit={async (event) => { event.preventDefault(); if (await actions.send({ action: "profile", profile: Object.fromEntries(fields.map(({ name }) => [name, draft[name]])) })) actions.setMessage("Restaurant settings saved."); }}>
      {fields.map(({ name, label }) => <FormField key={name} title={label}><input disabled={!actor.manager} required={name === "name"} value={draft[name]} onChange={(event) => setDraft((earlier) => ({ ...earlier, [name]: event.target.value }))} /></FormField>)}
      {actor.manager && <button className="primary" disabled={actions.pending}><Save size={17} /> Save settings</button>}
    </form></section><section className="panel stack"><h2>{upi ? "Guest checkout preview" : "Guest and receipt preview"}</h2><div className="profile-preview"><small>{upi ? "Merchant" : draft.location}</small><h2>{upi ? draft.merchantName : draft.name}</h2><p>{upi ? draft.upiId || "Use the restaurant’s merchant QR at the Counter." : draft.description}</p></div>
      {upi ? <><h3>Counter verification</h3><p>Match incoming merchant transactions by amount and reference. Test the pay button on Android and iPhone, then check the merchant QR fallback before service.</p><Link className="button" href="/counter/payments">Open Counter Payments</Link></> : <><span>{draft.address}</span><small>{draft.contact}</small><p>{draft.footer}</p></>}
    </section></div></>;
}

function StaffSettings({ state, actor, actions }: Props) {
  const [item, setItem] = useState<Staff>(state.staff[0] ?? blankStaff());
  const [password, setPassword] = useState("");
  return <><Heading title="Restaurant Settings" subtitle="Create staff logins and manage workspace access." /><SettingsNav tab="staff" />
    {!actor.manager ? <Empty>Manager permission is required.</Empty> : <div className="split"><section className="panel stack"><button className="primary" onClick={() => { setItem(blankStaff()); setPassword(""); }}><CirclePlus size={17} /> Add staff member</button>{state.staff.length ? state.staff.map((entry) => <button className={"queue-row " + (entry.id === item.id ? "chosen" : "")} key={entry.id} onClick={() => { setItem(entry.provisioning ? { ...entry, active: true } : entry); setPassword(""); }}><span><strong>{entry.name}</strong><small>{entry.username} · {entry.role}{entry.manager && " · Manager"}</small></span><Badge>{entry.provisioning ? "Setup incomplete" : entry.active ? "Active" : "Inactive"}</Badge></button>) : <Empty>No additional staff accounts configured.</Empty>}</section>
    <section className="panel stack"><h2>{item.id ? item.name : "New staff account"}</h2><form className="stack" onSubmit={async (event) => { event.preventDefault(); const saved = await actions.send({ action: "staff", staff: { id: item.id || undefined, name: item.name, username: item.username, role: item.role, manager: item.manager, active: item.active }, password: password || undefined }); if (saved) { setItem(saved); setPassword(""); actions.setMessage(item.id && !item.provisioning ? "Staff permissions saved." : "Staff login created."); } }}>
      <FormField title="Display name"><input value={item.name} onChange={(event) => setItem({ ...item, name: event.target.value })} required /></FormField>
      <FormField title={"Username"} hint={item.id ? undefined : "3–30 letters, numbers, periods, or underscores. No email address needed."}><input value={item.username} onChange={(event) => setItem({ ...item, username: event.target.value })} readOnly={Boolean(item.id)} required pattern={item.id ? undefined : staffUsernamePattern} autoComplete="off" autoCapitalize="none" spellCheck={false} /></FormField>
      <FormField title="Role"><select value={item.role} onChange={(event) => { const role = event.target.value as Staff["role"]; setItem({ ...item, role, manager: role === "counter" && item.manager }); }}><option value="counter">Counter</option><option value="kitchen">Kitchen</option><option value="waiter">Waiter</option></select></FormField>
      {(!item.id || item.provisioning) && <FormField title="Initial password" hint="Use 12–128 characters. Give the password directly to the staff member."><input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} required /></FormField>}
      {item.role === "counter" && <label className="radio-line"><input type="checkbox" checked={item.manager} onChange={(event) => setItem({ ...item, manager: event.target.checked })} /> Manager permission</label>}
      <label className="radio-line"><input type="checkbox" checked={item.active} onChange={(event) => setItem({ ...item, active: event.target.checked })} /> Active account</label>
      <button className="primary" disabled={actions.pending}><Check size={17} /> Save staff account</button>
    </form></section></div>}
  </>;
}
