"use client";
import { msg } from "@/lib/msg";
import { Link, usePlace, useT } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, refreshMe, useMe } from "@/lib/api";
import { exportClip } from "@/lib/engine";
import type { Plan } from "@/lib/engine/reframe";
import type { Clip } from "@/lib/engine/types";
import type { Project } from "@/lib/projects";
import { FREE_STYLES, PLANS } from "@/lib/plans";
import { Dialog } from "./dialog";
import { Mouth } from "./mouth";
import { Notice } from "./shell";
import { Schedule } from "./schedule";
import { SignIn } from "./signin";

type Props = { project: Project; file: File; clips: Clip[]; planFor: (c: Clip) => Promise<Plan | null>; logo?: string; onExported: (id: string, post: string) => void; onClose: () => void };
type Done = { clip: Clip; file: File; url: string };

export const fileName = (title: string) => `${title.replace(/[^\p{L}\p{N} ]+/gu, "").trim().slice(0, 60) || "clip"}.mp4`;
export function save(url: string, name: string) { const a = document.createElement("a"); a.href = url; a.download = name; a.click(); }

export function ExportDialog({ project, file, clips, planFor, logo, onExported, onClose }: Props) {
  const t = useT();
  const me = useMe();
  const [at, setAt] = useState(0), [progress, setProgress] = useState(0), [done, setDone] = useState<Done[]>([]), [error, setError] = useState<ApiError | Error>(), [usage, setUsage] = useState<{ used: number; limit: number; watermark: boolean }>();
  const started = useRef(false), closed = useRef(false);
  const locked = clips.length === 1 && me && ((!PLANS[me.plan].allStyles && !FREE_STYLES.includes(clips[0].captions)) || (!PLANS[me.plan].dubs && !!clips[0].dub));

  const run = async () => {
    started.current = true; setError(undefined);
    for (let i = done.length; i < clips.length && !closed.current; i++) {
      const clip = clips[i];
      setAt(i); setProgress(0);
      try {
        const permit = await api("/exports", { kind: "clip", key: `${project.id.slice(-60)}|${clip.start.toFixed(1)}-${clip.end.toFixed(1)}${clip.dub ? `-${clip.dub.lang}` : ""}` });
        setUsage(permit);
        const { blob } = await exportClip({ file, clip, plan: await planFor(clip), words: project.transcript.words, watermark: permit.watermark, logo }, setProgress);
        const out = new File([blob], fileName(clip.title), { type: "video/mp4" }), url = URL.createObjectURL(out);
        setDone((d) => [...d, { clip, file: out, url }]);
        onExported(clip.id, clip.post ?? "");
        if (clips.length > 1) save(url, out.name);
      } catch (e) { setError(e as Error); if (e instanceof ApiError || clips.length === 1) return; }
    }
    void refreshMe();
  };
  useEffect(() => { if (me?.user && !locked && !started.current) void run(); }, [me?.user?.id, locked]); // eslint-disable-line
  const finished = done.length === clips.length, one = finished && clips.length === 1 ? done[0] : undefined;
  const title = !me?.user ? msg("Sign in to export") : locked ? msg("This one needs Creator") : (error as ApiError)?.code === "limit" ? msg("You’re out of exports") : error ? msg("That didn’t work") : finished ? msg("Done. It’s yours.") : clips.length > 1 ? msg("Clip {at} of {clips}", { at: at + 1, clips: clips.length }) : msg("Making your clip");

  return (
    <Dialog title={title} onClose={() => { closed.current = true; onClose(); }}>
      {me && !me.user ? <><p className="mb-5">{t("It’s free: 5 exports a month, no card. Your video stays open here.")}</p><SignIn popup onDone={() => {}} /></>
        : locked ? <div className="space-y-4"><p>{t("The free plan exports the original voice, with the Loud and Clean styles. Creator adds dubbing, new voices and every style, with no Loudcut mark.")}</p><Link href="/pricing" className="btn btn-main w-full" target="_blank">{t("See plans")}</Link><button className="btn btn-line w-full" onClick={onClose}>{t("Go back")}</button></div>
        : (error as ApiError)?.code === "limit" ? <Limit message={error!.message} free={me?.plan === "free"} referral={me?.user?.referral} />
        : error ? <div className="space-y-4"><Notice>{error.message}</Notice><button className="btn btn-main w-full" onClick={() => void run()}>{t("Try again")}</button></div>
        : one ? <Result done={one} usage={usage} lang={project.transcript.lang} />
        : finished ? <div className="space-y-5"><p>{t("{clips} clips are in your downloads folder.", { clips: clips.length })}</p><Schedule spoken={project.transcript.lang} items={done.map((d) => ({ file: d.file, title: d.clip.title, post: d.clip.post || d.clip.title, synthetic: !!d.clip.dub }))} /></div>
        : <div>
            <Mouth state="chew" teeth={7} tooth="34px" className="h-36 rounded-[32px]"><div className="grid h-full place-items-center"><span className="display text-4xl text-milk tabular-nums">{Math.round(progress * 100)}%</span></div></Mouth>
            <p className="mt-4 text-[15px]" role="status">{t("Keep this tab open.")}{" "}{usage?.watermark && t("Free clips carry a small Loudcut mark.")}</p>
          </div>}
    </Dialog>
  );
}

function Result({ done, usage, lang }: { done: Done; lang: string; usage?: { used: number; limit: number; watermark: boolean } }) {
  const t = useT();
  const [post, setPost] = useState(done.clip.post || done.clip.title), [copied, setCopied] = useState(false);
  const share = typeof navigator !== "undefined" && navigator.canShare?.({ files: [done.file] });
  return (
    <div className="space-y-4">
      <video src={done.url} controls playsInline className="mx-auto max-h-[42dvh] rounded-2xl bg-cola" />
      <div className="flex gap-3">
        <button className="btn btn-main flex-1" onClick={() => save(done.url, done.file.name)}>{t("Download")}</button>
        {share && <button className="btn btn-line flex-1" onClick={() => void navigator.share({ files: [done.file], text: post }).catch(() => {})}>{t("Share to an app")}</button>}
      </div>
      <label className="block font-medium">{t("Text to post with it")}<textarea dir="auto" rows={3} className="field mt-1.5 py-3" value={post} onChange={(e) => { setPost(e.target.value); setCopied(false); }} /></label>
      <button className="btn btn-line btn-small" onClick={() => void navigator.clipboard.writeText(post).then(() => setCopied(true))}>{copied ? t("Copied") : t("Copy text")}</button>
      <Schedule spoken={done.clip.dub?.lang ?? lang} items={[{ file: done.file, title: done.clip.title, post, synthetic: !!done.clip.dub }]} />
      {usage && <p className="text-[15px] text-muted">{t("{used} of {limit} exports used this month.", { used: usage.used, limit: usage.limit })}{usage.watermark && <> <Link href="/pricing" target="_blank" className="underline underline-offset-4">{t("Remove the mark")}</Link></>}</p>}
    </div>
  );
}

export function Limit({ message, free, referral }: { message: string; free: boolean; referral?: string }) {
  const t = useT(), at = usePlace();
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-4">
      <p>{t("{message} They reset on the 1st.", { message: t(message) })}</p>
      {free && <><Link href="/pricing" target="_blank" className="btn btn-main w-full">{t("See plans")}</Link>
        <p>{t("Or invite a friend. When they export their first clip, you both get 2 more free exports every month.")}</p>
        <button className="btn btn-line w-full" onClick={() => void navigator.clipboard.writeText(`${location.origin}${at("/")}?ref=${referral}`).then(() => setCopied(true))}>{copied ? t("Link copied") : t("Copy my invite link")}</button></>}
    </div>
  );
}
