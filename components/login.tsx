"use client";
import { usePlace, useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { useMe } from "@/lib/api";
import { SignIn } from "./signin";
import { Notice } from "./shell";

/** Only paths on this site, so a crafted link can't send people elsewhere after signing in. */
export function safeNext(v: string | null, home = "/studio") {
  if (!v) return home;
  try { const u = new URL(v, location.origin); return u.origin === location.origin && v.startsWith("/") ? u.pathname + u.search : home; } catch { return home; }
}
export function Login() {
  const t = useT();
  const me = useMe(), at = usePlace();
  const [q, setQ] = useState<{ next: string; error: boolean }>();
  useEffect(() => { const s = new URLSearchParams(location.search); setQ({ next: safeNext(s.get("next"), at("/studio")), error: s.has("error") }); }, []);
  useEffect(() => { if (q && me?.user) location.replace(q.next); }, [q, me?.user]);
  return (
    <div className="rounded-frame bg-milk p-6 sm:p-9">
      <h1 className="display mb-6 text-4xl">{t("Come on in")}</h1>
      {q?.error && <div className="mb-5"><Notice>{t("Google didn’t finish signing you in. Try again, or use your email.")}</Notice></div>}
      <SignIn next={q?.next} onDone={() => location.replace(q?.next ?? at("/studio"))} />
    </div>
  );
}
