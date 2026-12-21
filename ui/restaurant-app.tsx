"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { ArrowRight, ClipboardList, Coffee, DoorOpen, Grid2X2, LogOut, MapPin, ReceiptText, Settings2, Store, UtensilsCrossed, WalletCards } from "lucide-react";
import { Alert, Brand, Loading, readJson, useActions, type Workspace } from "./common";
import { Button } from "./button";
import { GuestApp, ReceiptApp } from "./guest";
import { Counter } from "./counter";
import { Kitchen, Waiter } from "./service-views";

const navigation = [
  { href: "/counter", label: "Floor plan", icon: Grid2X2 },
  { href: "/counter/orders", label: "Orders", icon: ClipboardList },
  { href: "/counter/payments", label: "Payments", icon: WalletCards },
  { href: "/counter/menu", label: "Menu", icon: Coffee },
  { href: "/counter/report", label: "Shift report", icon: ReceiptText },
  { href: "/counter/settings", label: "Settings", icon: Settings2 },
];

export function RestaurantApp({ path }: { path: string[] }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: true } } }));
  return <QueryClientProvider client={client}><Route path={path} /></QueryClientProvider>;
}

function Route({ path }: { path: string[] }) {
  if (path[0] === "t") return <GuestApp table={path[1] ?? "12"} page={path[2] ?? "menu"} itemId={path[3]} />;
  if (path[0] === "receipt") return <ReceiptApp token={path[1] ?? ""} />;
  return <StaffApp path={path} />;
}

function StaffApp({ path }: { path: string[] }) {
  const router = useRouter();
  const workspace = useQuery({ queryKey: ["service", "staff"], queryFn: () => readJson<Workspace>("/api/service"), refetchInterval: 3000 });
  const actions = useActions();
  const { actor, state, demo, profile } = workspace.data ?? {};
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState("");
  const [table, setTable] = useState("12");
  async function doSignIn(event: React.FormEvent) {
    event.preventDefault();
    setSigningIn(true);
    setAuthError("");
    try {
      const login = username.trim().toLowerCase();
      const field = login.includes("@") ? "email" : "username";
      const response = await fetch("/api/auth/sign-in/" + field, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [field]: login, password }) });
      if (!response.ok) throw new Error("Could not sign in. Check your username and password.");
      const updated = await workspace.refetch();
      if (!updated.data?.actor) throw new Error("Ask your manager to activate your restaurant access.");
      router.push("/" + updated.data.actor.role);
    } catch (error) { setAuthError((error as Error).message); }
    finally { setSigningIn(false); }
  }
  if (workspace.isPending) return <Loading />;
  if (workspace.error && !workspace.data) return <main className="connection"><Brand /><Alert error={workspace.error.message} /><button onClick={() => workspace.refetch()}>Retry connection</button></main>;
  const section = path[0];
  if (!section) return <main className="welcome">
    <section className="welcome-hero"><div className="welcome-top"><Brand name={state?.profile.name ?? profile?.name} /><span className="service-mark"><span /> Restaurant service</span></div>
      <div className="welcome-body"><div><span className="overline">Dine-in service</span><h1>Restaurant<br />service.</h1><p>Seat guests, send orders, and settle the bill in one place.</p><Button asChild><Link href={actor ? "/" + actor.role : "/staff/sign-in"}>{actor ? "Open " + actor.role + " workspace" : "Staff sign-in"} <ArrowRight size={18} /></Link></Button></div><div className="welcome-image" aria-hidden="true" /></div>
    </section>
    <section className="welcome-foot"><MapPin size={22} /><div><strong>At the restaurant?</strong><p>Scan the QR sticker at your table to open the menu.</p></div>{demo && <form className="actions" onSubmit={(event) => { event.preventDefault(); router.push("/t/" + encodeURIComponent(table) + "/menu"); }}><label className="sr-only" htmlFor="demo-table">Demo table</label><input id="demo-table" value={table} onChange={(event) => setTable(event.target.value)} /><button type="submit">Open demo menu</button></form>}</section>
  </main>;
  if (!actor || !state || section === "staff") return <main className="sign-in">
    <section className="sign-brand"><Brand name={state?.profile.name ?? profile?.name} /><div><span className="overline">Tamarind House operations</span><p>From the first seat<br />to the last receipt.</p></div><div className="sign-map" aria-hidden="true"><span /><span /><span /><span /><span /><span /></div></section>
    <section className="sign-form"><div className="stack"><Link className="text-button" href="/"><DoorOpen size={16} /> Restaurant home</Link><h1>Staff sign-in</h1><p>Use your restaurant account to open your workspace.</p>
      <Alert error={authError || actions.error} />
      {demo ? <div className="stack demo-roles"><small>Local demo · choose a role to try the service flow</small>{(["manager", "counter", "kitchen", "waiter"] as const).map((role) => <button disabled={actions.pending} key={role} onClick={async () => { const result = await actions.send({ action: "demoSignIn", role }); if (result?.actor) router.push("/" + result.actor.role); }}><span>{({manager:"Counter manager",counter:"Counter operator",kitchen:"Kitchen",waiter:"Waiter"})[role]}</span><ArrowRight size={16} /></button>)}</div> : <form className="stack" onSubmit={doSignIn}><label className="field">Username<input autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(event) => setUsername(event.target.value)} required /></label><label className="field">Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label><button className="primary" disabled={signingIn}>{signingIn ? "Signing in…" : "Sign in"}</button></form>}
      <small>Need access? Ask your manager.</small></div></section>
  </main>;
  if (section !== actor.role) return <main className="connection"><Brand name={state.profile.name} /><Alert error="This workspace is assigned to a different staff role." /><Link className="button primary" href={"/" + actor.role}>Open your workspace</Link></main>;
  async function signOut() {
    if (demo) await actions.send({ action: "demoSignOut" });
    else await fetch("/api/auth/sign-out", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    await workspace.refetch();
    router.push("/staff/sign-in");
  }
  const sub = path[1] ?? "";
  const guestLink = state.tables.find((candidate) => !candidate.retired)?.id ?? "12";
  if (actor.role === "counter") return <div className="counter-shell">
    <aside className="sidebar"><Link href="/" className="brand-link"><Brand name={state.profile.name} /></Link>
      <nav aria-label="Counter navigation">{navigation.map(({ href, label, icon: Icon }) => <Link aria-current={(href === "/counter" ? !sub || sub === "join" || sub === "chairs" : href.includes("/" + sub)) ? "page" : undefined} key={href} href={href}><Icon size={19} />{label}</Link>)}</nav>
      <div className="sidebar-bottom"><Link href={"/t/" + guestLink + "/menu"} target="_blank"><Store size={17} /> Guest menu</Link><button className="quiet" onClick={signOut}><LogOut size={17} /> Sign out</button></div>
    </aside>
    <section className="desktop-workspace"><header className="work-header"><div><span>Counter</span><span className="separator">/</span><strong>{navigation.find((item) => item.href === "/counter/" + sub)?.label ?? "Floor plan"}</strong></div><div className="actions"><span className="service-mark"><span /> {demo ? "Local demo" : "Live service"}</span><div className="staff-pill"><span>{actor.name.slice(0, 1)}</span><div><strong>{actor.name}</strong><small>{actor.manager ? "Manager" : "Counter"}</small></div></div></div></header>
    <main className="workspace-content"><Alert error={actions.error || (workspace.error ? "Connection lost. Showing the last updated service state." : undefined)} message={actions.message} /><Counter state={state} actor={actor} page={sub} detail={path[2]} actions={actions} /></main></section>
  </div>;
  return <div className={actor.role === "kitchen" ? "kitchen-shell" : "waiter-shell"}>
    <header className="role-header"><Brand name={state.profile.name} small /><button className="quiet" onClick={signOut}><LogOut size={17} /> Sign out</button></header>
    <Alert error={actions.error || (workspace.error ? "Connection lost. Showing the last updated service state." : undefined)} message={actions.message} />
    {actor.role === "kitchen" ? <Kitchen state={state} page={sub} actions={actions} /> : <Waiter state={state} actor={actor} page={sub} detail={path[2]} actions={actions} />}
  </div>;
}
