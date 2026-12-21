"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { ArrowLeft, CircleAlert, LoaderCircle, UtensilsCrossed } from "lucide-react";
import type { Command, Service, Actor } from "@/lib/service";

export type Workspace = { actor: Actor | null; demo: boolean; profile?: { name: string }; state?: Service };
export type Send = (command: Command | { action: string; [key: string]: unknown }, onFailure?: (status: number) => void) => Promise<any>;
export const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: paise % 100 ? 2 : 0 }).format(paise / 100);
export const time = (value: number) => new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(value);
export const shortBill = (id: string) => "TH-" + id.slice(0, 8).toUpperCase();

export async function readJson<T>(url: string) {
  const response = await fetch(url, { cache: "no-store" });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? "Unable to connect to the restaurant service.");
  return body as T;
}

export function useActions(scope?: "guest") {
  const query = useQueryClient();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  async function send(command: Parameters<Send>[0], onFailure?: (status: number) => void) {
    setPending(true);
    setError("");
    setMessage("");
    let status = 0;
    try {
      const response = await fetch("/api/service", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...command, scope }),
      });
      status = response.status;
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Unable to save this change.");
      await query.invalidateQueries({ queryKey: ["service"] });
      return body.data ?? body;
    } catch (problem) {
      onFailure?.(status);
      setError(problem instanceof Error ? problem.message : "Unable to connect. Check the current status before retrying.");
      await query.invalidateQueries({ queryKey: ["service"] });
      return null;
    } finally {
      setPending(false);
    }
  }
  return { send, pending, error, setError, message, setMessage };
}

export function Brand({ name = "Tamarind House", small = false }: { name?: string; small?: boolean }) {
  return <div className={small ? "brand small" : "brand"}><span className="brand-mark"><UtensilsCrossed size={17} /></span><div><strong>{name}</strong><small>restroQR</small></div></div>;
}

export function Badge({ children, tone }: { children: React.ReactNode; tone?: string }) {
  const label = String(children).toLowerCase();
  const color = tone ?? (/pending|awaiting|preparing|verification|review|cleaning/.test(label) ? "amber" : /available|ready|paid|served|occupied|open|confirmed|applied/.test(label) ? "green" : /failed|voided|sold out|out of service/.test(label) ? "rose" : "neutral");
  return <span className={"badge " + color}><span aria-hidden="true" />{children}</span>;
}

export function Alert({ error, message }: { error?: string; message?: string }) {
  if (!error && !message) return null;
  return <div className={error ? "alert amber" : "alert green"} role={error ? "alert" : "status"}><CircleAlert size={17} />{error || message}</div>;
}
export function Heading({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{actions && <div className="actions">{actions}</div>}</div>;
}
export function Empty({ children }: { children: React.ReactNode }) { return <div className="empty">{children}</div>; }
export function Back({ href, children }: { href: string; children: React.ReactNode }) { return <Link className="text-button" href={href}><ArrowLeft size={17} />{children}</Link>; }
export function Loading() { return <div className="loading"><LoaderCircle size={20} className="spin" /> Loading restaurant service…</div>; }
export function FormField({ title, children, hint }: { title: string; children: React.ReactNode; hint?: string }) {
  return <label className="field"><span>{title}</span>{children}{hint && <small>{hint}</small>}</label>;
}
