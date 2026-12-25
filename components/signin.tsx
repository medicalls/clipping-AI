"use client";
import { Link, T, useLang, usePlace, useT } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { api, refreshMe, useConfig, visit } from "@/lib/api";
import { Notice } from "./shell";

/** `popup` keeps the studio (and the video loaded in it) open while Google signs in elsewhere. */
export function SignIn({ next: given, popup = false, onDone }: { next?: string; popup?: boolean; onDone: () => void }) {
  const t = useT();
  const config = useConfig(), lang = useLang(), at = usePlace(), next = given ?? at("/studio");
  const [email, setEmail] = useState(""), [code, setCode] = useState(""), [step, setStep] = useState<"email" | "code">("email"), [busy, setBusy] = useState(false), [error, setError] = useState(""), [waiting, setWaiting] = useState(false);
  const done = useRef(onDone); done.current = onDone;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(async () => { if ((await refreshMe())?.user) { clearInterval(t); done.current(); } }, 1500);
    return () => clearInterval(t);
  }, [waiting]);

  const google = () => {
    const v = visit(), q = new URLSearchParams({ next: popup ? at("/signed-in") : next, lang, ref: v.ref ?? "", source: v.source ?? "" });
    if (popup) { window.open(`/api/auth/google?${q}`, "_blank", "width=480,height=680"); setWaiting(true); } else location.href = `/api/auth/google?${q}`;
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError("");
    try {
      if (step === "email") {
        const r = await api("/auth/code", { email, lang });
        if (r.code) setCode(r.code); // only the development server sends the code back
        setStep("code");
      } else { await api("/auth/verify", { email, code, lang, ...visit() }); await refreshMe(); done.current(); }
    } catch (x) { setError((x as Error).message); }
    setBusy(false);
  };
  if (config && !config.google && !config.email) return <Notice>{t("Sign-in isn’t switched on yet. You can still find and preview clips.")}</Notice>;
  return (
    <div className="space-y-4">
      {config?.google && <><button type="button" onClick={google} className="btn btn-line w-full bg-white"><svg viewBox="0 0 24 24" className="size-5" aria-hidden><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.6Z" /><path fill="#34A853" d="M12 23.5c3.1 0 5.7-1 7.6-2.8l-3.7-2.9a6.9 6.9 0 0 1-10.3-3.6H1.8v3A11.5 11.5 0 0 0 12 23.5Z" /><path fill="#FBBC05" d="M5.6 14.2a6.9 6.9 0 0 1 0-4.4v-3H1.8a11.5 11.5 0 0 0 0 10.4l3.8-3Z" /><path fill="#EA4335" d="M12 5.1c1.7 0 3.2.6 4.4 1.7l3.3-3.3A11.5 11.5 0 0 0 1.8 6.8l3.8 3A6.9 6.9 0 0 1 12 5.1Z" /></svg>{waiting ? t("Finish in the Google window") : t("Continue with Google")}</button>{config.email && <p className="text-center text-[15px] text-muted">{t("or use your email")}</p>}</>}
      {config?.email !== false && (
        <form onSubmit={submit} className="space-y-3">
          {step === "email" ? (
            <label className="block font-medium">{t("Email")}<input className="field mt-1.5" dir="ltr" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          ) : (
            <label className="block font-medium">{t("Enter the 6-digit code sent to {email}", { email })}<input className="field mt-1.5 text-2xl font-bold tracking-[0.3em]" dir="ltr" inputMode="numeric" autoComplete="one-time-code" required autoFocus maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} /></label>
          )}
          {error && <Notice>{error}</Notice>}
          <button className="btn btn-main w-full" disabled={busy}>{busy ? t("One moment") : step === "email" ? t("Email me a code") : t("Sign in")}</button>
          {step === "code" && <button type="button" className="w-full py-2 text-[15px] underline underline-offset-4" onClick={() => { setStep("email"); setCode(""); setError(""); }}>{t("Use another email")}</button>}
        </form>
      )}
      <p className="text-sm leading-snug text-muted"><T k="By signing in you agree to the <a>terms</a> and <aa>privacy policy</aa>." a={(x: React.ReactNode) => <Link className="underline" href="/terms" target="_blank">{x}</Link>} aa={(x: React.ReactNode) => <Link className="underline" href="/privacy" target="_blank">{x}</Link>} /></p>
    </div>
  );
}
