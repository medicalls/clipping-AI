"use client";
import { msg } from "./msg";
import { useSyncExternalStore } from "react";
import type { Interval, PlanId } from "./plans";
import type { CaptionStyle } from "./engine/types";
import type { Lang } from "./msg";

export class ApiError extends Error { constructor(message: string, public status: number, public code?: string) { super(message); } }

export async function api<T = any>(path: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method, headers: body === undefined || body instanceof FormData ? undefined : { "content-type": "application/json" }, body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body) });
  } catch { throw new ApiError(msg("You seem to be offline. Check your connection and try again."), 0); }
  const data = await res.json().catch(() => null) as any;
  if (!res.ok) throw new ApiError(data?.error ?? msg("Something broke on our side. Try again in a minute."), res.status, data?.code);
  return data;
}

export type Kit = { id: string; name: string; accent: string; captions: CaptionStyle; logo: string | null };
export type Me = {
  user: { id: string; email: string; name: string; admin: boolean; profile: { topics?: string; kits?: Kit[] }; referral: string; tips: boolean; lang: Lang } | null;
  plan: PlanId; comped: boolean; clips: { used: number; limit: number }; topics: { used: number; limit: number }; ads: { used: number; limit: number }; pictures: { used: number; limit: number }; referrals: number;
  subscription: { plan: PlanId; interval: Interval; status: string; amount: number; periodEnd: number; canceling: boolean; half: boolean } | null;
};
export type Config = { google: boolean; email: boolean; stock: boolean; billing: boolean; launch: number; pictures: boolean; youtube: boolean };

function store<T>(load: () => Promise<T>) {
  let value: T | undefined, started = false;
  const listeners = new Set<() => void>();
  const refresh = async () => { try { value = await load(); listeners.forEach((l) => l()); } catch { /* pages keep working signed out */ } return value; };
  const subscribe = (l: () => void) => { listeners.add(l); if (!started) { started = true; void refresh(); } return () => { listeners.delete(l); }; };
  return { refresh, use: () => useSyncExternalStore(subscribe, () => value, () => undefined) };
}
const guest: Me = { user: null, plan: "free", comped: false, clips: { used: 0, limit: 5 }, topics: { used: 0, limit: 1 }, ads: { used: 0, limit: 1 }, pictures: { used: 0, limit: 2 }, referrals: 0, subscription: null };
const me = store<Me>(async () => ({ ...guest, ...(await api<Me>("/me")) }));
const config = store<Config>(() => api("/config"));
export const useMe = me.use, refreshMe = me.refresh, useConfig = config.use;

export const track = (name: string) => { void fetch("/api/event", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }), keepalive: true }).catch(() => {}); };

/** Remembers which link brought the visitor, so sign-ups can be credited. Kept in this browser only. */
export function rememberVisit() {
  const q = new URLSearchParams(location.search);
  if (q.get("ref")) localStorage.setItem("lc_ref", q.get("ref")!.slice(0, 20));
  const source = q.get("utm_source") || (document.referrer && !document.referrer.startsWith(location.origin) ? new URL(document.referrer).hostname.replace(/^www\./, "") : "");
  if (source && !localStorage.getItem("lc_source")) localStorage.setItem("lc_source", source.slice(0, 60));
  if (!sessionStorage.getItem("lc_seen")) { sessionStorage.setItem("lc_seen", "1"); track("visit"); }
}
export const visit = () => ({ ref: localStorage.getItem("lc_ref") ?? undefined, source: localStorage.getItem("lc_source") ?? undefined });
