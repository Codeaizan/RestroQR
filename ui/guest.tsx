"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BellRing, Check, CircleHelp, CreditCard, Menu as MenuIcon, Minus, Plus, ReceiptText, Search, ShoppingBag, Smartphone, Wallet } from "lucide-react";
import { available } from "@/lib/view-model";
import type { Line, LineInput, MenuItem, Order, Payment, Request } from "@/lib/service";
import { Alert, Back, Badge, Brand, Empty, FormField, Loading, money, readJson, shortBill, time, useActions } from "./common";
import { Button } from "./button";

export type GuestData = {
  profile: { name: string; location: string; description: string }; label: string; table: string;
  menu: MenuItem[]; joined: boolean; canJoin: boolean; featuredItemId?: string; visit?: { id: string; phase: string; discount: number; total: number };
  orders?: Order[]; requests?: Request[]; payments?: Payment[]; paid?: boolean; receiptToken?: string; merchant?: { id: string; name: string } | null;
};
type CartLine = LineInput & { cartId: string; name: string };
type Receipt = { number: string; restaurant: string; address: string; contact: string; footer: string; label: string; paidAt: number; method: string; reference: string; total: number; discount: number; orders: { id: string; lines: Line[] }[] };

function QuantityStepper({ name, quantity, onChange }: { name: string; quantity: number; onChange: (quantity: number) => void }) {
  return <div className="quantity-stepper" role="group" aria-label={name + " quantity"}>
    <button type="button" aria-label={"Decrease " + name + " quantity"} disabled={quantity <= 1} onClick={() => onChange(quantity - 1)}><Minus size={17} /></button>
    <output aria-label={name + " quantity"}>{quantity}</output>
    <button type="button" aria-label={"Increase " + name + " quantity"} disabled={quantity >= 50} onClick={() => onChange(quantity + 1)}><Plus size={17} /></button>
  </div>;
}

export function DishForm({ item, onAdd, action = "Add to cart" }: { item: MenuItem; onAdd: (line: LineInput) => void; action?: string }) {
  const [size, setSize] = useState(item.sizes?.[0]?.name ?? "");
  const [choice, setChoice] = useState(item.choices?.[0] ?? "");
  const [note, setNote] = useState("");
  const [extras, setExtras] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);
  const unit = (item.sizes?.find((value) => value.name === size)?.price ?? item.price) + (item.extras ?? []).filter((option) => extras.includes(option.name)).reduce((amount, option) => amount + option.price, 0);
  return <form className="stack dish-form" onSubmit={(event) => { event.preventDefault(); onAdd({ itemId: item.id, size: size || undefined, choice: choice || undefined, extras, note, quantity, expectedPrice: unit }); }}>
    {item.sizes?.length ? <fieldset><legend>Size</legend>{item.sizes.map((option) => <label className="radio-line" key={option.name}><input type="radio" name="size" checked={size === option.name} onChange={() => setSize(option.name)} /><span>{option.name}</span><strong>{money(option.price)}</strong></label>)}</fieldset> : null}
    {item.choices?.length ? <fieldset><legend>Options</legend><div className="chips">{item.choices.map((option) => <button type="button" aria-pressed={choice === option} className={choice === option ? "selected" : ""} key={option} onClick={() => setChoice(option)}>{option}</button>)}</div></fieldset> : null}
    {item.extras?.length ? <fieldset><legend>Extras <small>Optional</small></legend>{item.extras.map((option) => <label key={option.name} className="radio-line"><input type="checkbox" checked={extras.includes(option.name)} onChange={() => setExtras((previous) => previous.includes(option.name) ? previous.filter((name) => name !== option.name) : [...previous, option.name])} /><span>{option.name}</span><strong>+{money(option.price)}</strong></label>)}</fieldset> : null}
    <FormField title="Note for the chef" hint="Optional. The kitchen sees this note on this dish."><textarea maxLength={240} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Sauce on the side, please" rows={2} /></FormField>
    <div className="actions dish-actions"><QuantityStepper name={item.name} quantity={quantity} onChange={setQuantity} /><button className="primary grow" disabled={!available(item)}>{available(item) ? action + " · " + money(unit * quantity) : "Sold out"}</button></div>
  </form>;
}

function CartRows({ cart, onRemove, onQuantity }: { cart: CartLine[]; onRemove: (id: string) => void; onQuantity: (id: string, quantity: number) => void }) {
  return <div>{cart.map((line) => <div className="list-row cart-row" key={line.cartId}><div><strong>{line.name}</strong><LineOptions line={line} /></div><strong>{money(line.expectedPrice * line.quantity)}</strong><div className="actions cart-controls"><QuantityStepper name={line.name} quantity={line.quantity} onChange={(quantity) => onQuantity(line.cartId, quantity)} /><button className="quiet" onClick={() => onRemove(line.cartId)} aria-label={"Remove " + line.name}>Remove</button></div></div>)}</div>;
}

export function LineOptions({ line }: { line: Pick<LineInput, "size" | "choice" | "extras" | "note"> }) {
  const choices = [line.size, line.choice, ...(line.extras ?? [])].filter(Boolean);
  return <>{choices.length ? <small>{choices.join(" · ")}</small> : null}{line.note && <small className="chef-note">Chef note · {line.note}</small>}</>;
}

function BillLines({ orders }: { orders: { id: string; source?: string; lines: Line[] }[] }) {
  return <div className="stack">{orders.map((order, index) => <details className="bill-round" key={order.id} open><summary><span>Round {index + 1}<small>{order.source === "waiter" ? "Placed by waiter" : order.id}</small></span><strong>{money(order.lines.filter((line) => line.status !== "Voided").reduce((total, line) => total + line.quantity * line.unitPrice, 0))}</strong></summary>{order.lines.map((line) => <div className="list-row" key={line.id}><div><strong>{line.quantity} × {line.name}</strong><LineOptions line={{ ...line, note: undefined }} />{line.status === "Voided" && <Badge>Voided</Badge>}</div><span>{money(line.quantity * line.unitPrice)}</span></div>)}</details>)}</div>;
}

export function GuestApp({ table, page: routePage, itemId }: { table: string; page: string; itemId?: string }) {
  const router = useRouter();
  const root = "/t/" + encodeURIComponent(table);
  const data = useQuery({ queryKey: ["service", "guest", table], queryFn: () => readJson<GuestData>("/api/service?mode=guest&table=" + encodeURIComponent(table)), refetchInterval: 3500 });
  const actions = useActions("guest");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartKey, setCartKey] = useState("");
  const [receiptOrder, setReceiptOrder] = useState("");
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [code, setCode] = useState("");
  const [priceReview, setPriceReview] = useState(false);
  const [hydratedTable, setHydratedTable] = useState("");
  useEffect(() => {
    try { const previous = JSON.parse(localStorage.getItem("restroqr-cart-" + table) ?? "{}"); setCart(previous.lines ?? []); setCartKey(previous.key ?? ""); setReceiptOrder(previous.last ?? ""); }
    catch { setCart([]); setCartKey(""); setReceiptOrder(""); }
    setHydratedTable(table);
  }, [table]);
  useEffect(() => {
    if (hydratedTable === table) localStorage.setItem("restroqr-cart-" + table, JSON.stringify({ lines: cart, key: cartKey, last: receiptOrder }));
  }, [cart, cartKey, receiptOrder, table, hydratedTable]);

  if (data.isPending) return <Loading />;
  if (!data.data) return <main className="connection"><Brand /><Alert error={data.error?.message} /><button onClick={() => data.refetch()}>Retry</button></main>;
  const restaurant = data.data;
  if (!restaurant.joined) return <main className="guest-background"><div className="guest-phone guest-app">
    <header className="guest-header"><span className="guest-brand">{restaurant.profile.name}</span><span className="table-label">{restaurant.label}</span></header>
    <section className="guest-content stack join-content">
      <h1>Enter your table code</h1>
      <p>{restaurant.canJoin ? "Use the six-digit code your waiter gave you to open the menu." : "Ask your waiter to open a visit and give you the six-digit code."}</p>
      <Alert error={actions.error || data.error?.message} />
      <form className="stack" onSubmit={async (event) => {
        event.preventDefault();
        if (await actions.send({ action: "join", table, code })) router.replace(root + "/menu");
      }}>
        <FormField title="Code from your waiter"><input inputMode="numeric" autoComplete="one-time-code" className="join-input" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} required pattern="[0-9]{6}" /></FormField>
        <button className="primary" disabled={actions.pending || code.length !== 6}>Open menu</button>
      </form>
      {restaurant.receiptToken && <Link className="button" href={"/receipt/" + restaurant.receiptToken}>View paid receipt</Link>}
    </section>
  </div></main>;
  const page = routePage === "join" ? "menu" : routePage;
  const { visit, menu, paid, receiptToken } = restaurant;
  const total = cart.reduce((sum, line) => sum + line.quantity * line.expectedPrice, 0);
  const currentOrder = restaurant.orders?.find((order) => order.id === receiptOrder);
  const request = restaurant.requests?.find((item) => item.kind === "Help" && item.status !== "Resolved");
  const billRequest = restaurant.requests?.find((item) => item.kind === "Bill" && item.status !== "Resolved");
  const pendingUpi = restaurant.payments?.some((payment) => payment.status === "Pending" && payment.method === "UPI");
  const paymentSelection = restaurant.payments?.find((payment) => payment.status === "Pending");
  const navigate = (target: string) => router.push(root + "/" + target);
  const storeCart = (next: CartLine[]) => { setCart(next); setCartKey(""); setPriceReview(false); };
  function add(item: MenuItem, line: LineInput) {
    storeCart([...cart, { ...line, name: item.name, cartId: crypto.randomUUID() }]);
    navigate("menu");
  }
  const conflicts = cart.flatMap<{ id: string; name: string; price?: number }>((line) => {
    const item = menu.find((candidate) => candidate.id === line.itemId);
    if (!item || !available(item) || (line.size && !item.sizes?.some((option) => option.name === line.size)) || (line.choice && !item.choices?.includes(line.choice)) || line.extras?.some((extra) => !item.extras?.some((option) => option.name === extra))) return [{ id: line.cartId, name: line.name, price: undefined }];
    const price = (item.sizes?.find((option) => option.name === line.size)?.price ?? item.price) + (item.extras ?? []).filter((option) => line.extras?.includes(option.name)).reduce((sum, option) => sum + option.price, 0);
    return price === line.expectedPrice ? [] : [{ id: line.cartId, name: line.name, price }];
  });
  async function place() {
    if (!restaurant.joined || !visit) return navigate("join?return=cart");
    if (conflicts.length && !cartKey) {
      setPriceReview(true);
      return;
    }
    const key = cartKey || crypto.randomUUID();
    setCartKey(key);
    const result = await actions.send({ action: "order", visitId: visit.id, key, lines: cart.map(({ cartId, name, ...line }) => line) }, (status) => {
      if (status >= 400 && status < 500) setCartKey("");
    });
    if (!result) return;
    setReceiptOrder(result.id);
    storeCart([]);
    navigate("confirmation");
  }
  async function startPayment(method: "UPI" | "Card" | "Cash") {
    if (!visit) return;
    if (method === "UPI" && !restaurant.merchant) {
      actions.setMessage("Ask the Counter for the restaurant’s merchant QR.");
      return;
    }
    const result = await actions.send({ action: "startPayment", visitId: visit.id, method });
    if (result && method === "UPI" && restaurant.merchant) {
      const parameters = new URLSearchParams({ pa: restaurant.merchant.id, pn: restaurant.merchant.name, am: (visit.total / 100).toFixed(2), cu: "INR", tn: shortBill(visit.id) });
      window.location.href = "upi://pay?" + parameters.toString();
    }
  }
  const item = menu.find((entry) => entry.id === itemId);
  const featured = menu.find((entry) => entry.id === restaurant.featuredItemId && available(entry));
  const listed = menu.filter((entry) => (filter === "All" || entry.category === filter) && entry.name.toLowerCase().includes(search.toLowerCase()));
  const cartCount = cart.reduce((count, line) => count + line.quantity, 0);
  const nav = <nav className="phone-nav" aria-label="Guest navigation">{[{ label: "Menu", path: "menu", Icon: MenuIcon }, { label: "Cart", path: "cart", Icon: ShoppingBag }, { label: "Bill", path: "bill", Icon: ReceiptText }, { label: "Help", path: "help", Icon: CircleHelp }].map(({ label, path, Icon }) => <Link key={path} href={root + "/" + path} aria-current={page === path || (page === "item" && path === "menu") ? "page" : undefined}><span className="nav-icon"><Icon size={19} />{path === "cart" && cartCount > 0 && <span className="nav-count">{cartCount}</span>}</span>{label}</Link>)}</nav>;
  return <main className="guest-background"><div className="guest-phone guest-app"><header className="guest-header"><Link href={root + "/menu"} className="guest-brand">{restaurant.profile.name}</Link><span className="table-label">{restaurant.label}</span></header>
    <Alert error={actions.error || data.error?.message} message={actions.message} />
    {page === "menu" && <>
      {featured && !search && filter === "All" && <article className="guest-feature">{featured.image && <img src={featured.image} alt={featured.name} />}<div><small>Featured dish</small><h2>{featured.name}</h2><p>{featured.description}</p><div className="actions spread"><strong>{featured.sizes?.length ? "From " : ""}{money(featured.price)}</strong><Link className="button primary" href={root + "/item/" + featured.id}>View dish <ArrowRight size={16} /></Link></div></div></article>}
      <section className="guest-content stack"><h1>Menu</h1><div className="search-input"><Search size={17} /><input aria-label="Search menu" placeholder="Search the menu" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
      <div className="chips">{["All", ...new Set(menu.map((item) => item.category))].map((category) => <button key={category} className={filter === category ? "selected" : ""} onClick={() => setFilter(category)}>{category}</button>)}</div>
      {listed.length ? <div>{listed.map((entry) => <Link className="menu-row" key={entry.id} href={root + "/item/" + entry.id}><div><strong>{entry.name}</strong><small>{entry.description}</small><span>{entry.sizes?.length ? "From " : ""}{money(entry.price)}</span></div>{available(entry) ? <span className="row-add">+</span> : <Badge>Sold out</Badge>}</Link>)}</div> : <Empty>No dishes match your search.</Empty>}
      </section>
    </>}
    {page === "item" && <section className="guest-content stack">
      <Back href={root + "/menu"}>Menu</Back>{!item ? <Empty>This dish is unavailable.</Empty> : <>{item.image && <img src={item.image} className="dish-image" alt={item.name} />}<h1>{item.name}</h1><p>{item.description}</p>{item.vegetarian && <Badge tone="green">Vegetarian</Badge>}{visit?.phase === "Locked" ? <Alert message="Ordering has closed for this visit." /> : <DishForm key={item.id} item={item} onAdd={(line) => add(item, line)} />}</>}
    </section>}
    {page === "cart" && <section className="guest-content stack"><Back href={root + "/menu"}>Menu</Back><h1>Your cart</h1>
      {cart.length ? <><CartRows cart={cart} onRemove={(id) => storeCart(cart.filter((line) => line.cartId !== id))} onQuantity={(id, quantity) => { if (quantity >= 1 && quantity <= 50) storeCart(cart.map((line) => line.cartId === id ? { ...line, quantity } : line)); }} />
      {conflicts.length > 0 && (priceReview || visit) && <Alert error={conflicts.map((change) => change.name + (change.price === undefined ? " is unavailable or its options changed." : " is now " + money(change.price) + ".")).join(" ")} />}
      <div className="list-row total"><strong>Total</strong><strong>{money(total)}</strong></div>
      {cartKey && restaurant.joined ? <Button onClick={place} disabled={actions.pending}>{actions.pending ? "Checking your order…" : "Check previous submission"}</Button> : conflicts.some((change) => change.price !== undefined) && !conflicts.some((change) => change.price === undefined) ? <Button onClick={() => storeCart(cart.map((line) => ({ ...line, expectedPrice: conflicts.find((change) => change.id === line.cartId)?.price ?? line.expectedPrice })))}>Accept updated prices</Button> : <Button onClick={place} disabled={actions.pending || visit?.phase === "Locked" || conflicts.some((change) => change.price === undefined)}>{restaurant.joined ? "Place order · " + money(total) : "Join table to order"}</Button>}</> : <Empty>Your cart is empty.</Empty>}
    </section>}
    {page === "bill" && <section className="guest-content stack"><h1>Table bill</h1>
      {!visit ? <><p>Join the current seating to see the table bill.</p><Link className="button primary" href={root + "/join?return=bill"}>Join table</Link>{receiptToken && <Link className="button" href={"/receipt/" + receiptToken}>View paid receipt</Link>}</> : <><Badge>{paid ? "Paid" : visit.phase === "Locked" ? "Finalized bill" : "Running bill"}</Badge>
      {restaurant.orders?.length ? <BillLines orders={restaurant.orders} /> : <Empty>No orders yet.</Empty>}
      {visit.discount > 0 && <div className="list-row"><span>Discount</span><strong>−{money(visit.discount)}</strong></div>}
      <div className="list-row total"><strong>Total</strong><strong>{money(visit.total)}</strong></div>
      {paid && receiptToken ? <Link className="button primary" href={"/receipt/" + receiptToken}>View receipt</Link> : visit.phase === "Locked" ? <Link className="button primary" href={root + "/pay"}>Choose payment</Link> : billRequest ? <Alert message="Your waiter will review the bill." /> : <button className="primary" disabled={actions.pending} onClick={() => actions.send({ action: "request", kind: "Bill", visitId: visit.id })}>Request bill</button>}</>}
    </section>}
    {page === "pay" && <section className="guest-content stack"><Back href={root + "/bill"}>View itemized bill</Back><h1>Pay your bill</h1>
      {!visit || visit.phase !== "Locked" ? <Empty>Your waiter will review and finalize the bill first.</Empty> : <>
      <div className="payment-total"><span>Finalized bill · {shortBill(visit.id)}</span><strong>{money(visit.total)}</strong><Badge>{paid ? "Paid" : "Ordering closed"}</Badge></div>
      {paid && receiptToken ? <Link className="button primary" href={"/receipt/" + receiptToken}>View paid receipt</Link> : <>
      {pendingUpi ? <div className="alert amber stack"><strong>Awaiting UPI verification</strong><span>If you paid, tell your waiter. Ask the Counter for help if you need to pay another way.</span><Link className="button primary" href={root + "/help"}>Call waiter</Link></div> : paymentSelection ? <Alert message={"Pay by " + paymentSelection.method.toLowerCase() + " at the Counter."} /> : <button className="primary" disabled={actions.pending} onClick={() => startPayment("UPI")}><Smartphone size={18} /> Pay with UPI</button>}
      <div className="stack"><button disabled={actions.pending || Boolean(paymentSelection)} onClick={() => startPayment("Card")}><CreditCard size={17} /> Card at Counter</button><button disabled={actions.pending || Boolean(paymentSelection)} onClick={() => startPayment("Cash")}><Wallet size={17} /> Cash at Counter</button></div>
      {pendingUpi ? <small>The Counter can record a replacement payment. The original payment could still go through.</small> : <small>If your UPI app cannot open, ask for the merchant QR at the Counter.</small>}</>}
      </>}
    </section>}
    {page === "help" && <section className="guest-content stack"><h1>Help at your table</h1><p>Your waiter can help with your order or anything you need at the table.</p>
      {!visit ? <Link className="button primary" href={root + "/join?return=help"}>Join table to call the waiter</Link> : request ? <div className="help-status"><BellRing size={25} /><h2>Waiter notified</h2><Badge>{request.status}</Badge><p>{request.owner ? request.owner + " acknowledged your request." : "A waiter will come to " + restaurant.label + "."}</p><small>Requested at {time(request.created)}</small></div> : <button className="primary" disabled={actions.pending} onClick={() => actions.send({ action: "request", kind: "Help", visitId: visit.id })}><BellRing size={17} /> Call waiter</button>}
      <Link className="text-button" href={root + "/bill"}>Request the bill from Bill <ArrowRight size={16} /></Link>
    </section>}
    {page === "confirmation" && <section className="guest-content stack"><div className="confirmation-mark"><Check size={27} /></div><h1>Order sent</h1><p>{currentOrder ? currentOrder.id + " · " + restaurant.label : restaurant.label}</p>
      {currentOrder && <BillLines orders={[currentOrder]} />}<div className="list-row total"><span>Current table bill</span><strong>{money(visit?.total ?? 0)}</strong></div><Link className="button primary" href={root + "/menu"}>Back to menu</Link><Link className="text-button" href={root + "/bill"}>View table bill</Link>
    </section>}
    {nav}
  </div></main>;
}

export function ReceiptApp({ token, staffVisit }: { token?: string; staffVisit?: string }) {
  const query = useQuery({ queryKey: ["service", "receipt", token ?? staffVisit], queryFn: () => readJson<{ receipt: Receipt }>("/api/service?" + (staffVisit ? "mode=staff-receipt&visit=" + encodeURIComponent(staffVisit) : "mode=receipt&token=" + encodeURIComponent(token ?? ""))) });
  if (query.isPending) return <Loading />;
  const receipt = query.data?.receipt;
  if (!receipt) return <main className="connection"><Alert error={query.error?.message ?? "No paid receipt was found."} /><p>Ask at the Counter for a copy.</p></main>;
  function download() {
    if (!receipt) return;
    const text = [
      receipt.restaurant, receipt.address, receipt.contact, "",
      "Paid receipt " + receipt.number + " · " + receipt.label,
      new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(receipt.paidAt),
      ...receipt.orders.flatMap((order) => ["", order.id, ...order.lines.map((line) => line.quantity + " × " + line.name + " · " + [line.size, line.choice, ...(line.extras ?? [])].filter(Boolean).concat(money(line.quantity * line.unitPrice)).join(" · "))]),
      "", ...(receipt.discount ? ["Discount " + money(receipt.discount)] : []),
      "Paid " + money(receipt.total) + " via " + receipt.method + " · " + receipt.reference,
      "Balance due " + money(0), "", receipt.footer,
    ].join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = receipt.number + "-receipt.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <main className="guest-background print-surface"><article className="guest-phone guest-content stack"><Brand name={receipt.restaurant} /><div className="payment-total"><Badge>Paid</Badge><strong>{money(receipt.total)}</strong><span>Receipt {receipt.number} · {receipt.label}</span></div>{receipt.address && <p>{receipt.address}</p>}{receipt.contact && <small>{receipt.contact}</small>}<BillLines orders={receipt.orders} />{receipt.discount > 0 && <div className="list-row"><span>Discount</span><strong>−{money(receipt.discount)}</strong></div>}<div className="list-row"><span>{receipt.method} · {receipt.reference} · {time(receipt.paidAt)}</span><strong>Balance due {money(0)}</strong></div><p>{receipt.footer}</p><Button className="no-print" onClick={staffVisit ? () => window.print() : download}>{staffVisit ? "Print receipt" : "Download receipt"}</Button><small className="no-print">You can also get a copy at the Counter.</small></article></main>;
}
