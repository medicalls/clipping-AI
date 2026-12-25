"use client";
import Link from "next/link";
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
import { SignIn } from "./signin";

type Props = { project: Project; file: File; clips: Clip[]; planFor: (c: Clip) => Promise<Plan | null>; logo?: string; onExported: (id: string, post: string) => void; onClose: () => void };
type Done = { clip: Clip; file: File; url: string };

export const fileName = (title: string) => `${title.replace(/[^\p{L}\p{N} ]+/gu, "").trim().slice(0, 60) || "clip"}.mp4`;
export function save(url: string, name: string) { const a = document.createElement("a"); a.href = url; a.download = name; a.click(); }

export function ExportDialog({ project, file, clips, planFor, logo, onExported, onClose }: Props) {
  const me = useMe();
  const [at, setAt] = useState(0), [progress, setProgress] = useState(0), [done, setDone] = useState<Done[]>([]), [error, setError] = useState<ApiError | Error>(), [usage, setUsage] = useState<{ used: number; limit: number; watermark: boolean }>();
  const started = useRef(false), closed = useRef(false);
  const locked = clips.length === 1 && me && !PLANS[me.plan].allStyles && !FREE_STYLES.includes(clips[0].captions);

  const run = async () => {
    started.current = true; setError(undefined);
    for (let i = done.length; i < clips.length && !closed.current; i++) {
      const clip = clips[i];
      setAt(i); setProgress(0);
      try {
        const permit = await api("/exports", { kind: "clip", key: `${project.id.slice(-60)}|${clip.start.toFixed(1)}-${clip.end.toFixed(1)}` });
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
  const title = !me?.user ? "Sign in to export" : locked ? "This style is on Creator" : (error as ApiError)?.code === "limit" ? "You’re out of exports" : error ? "That didn’t work" : finished ? "Done. It’s yours." : clips.length > 1 ? `Clip ${at + 1} of ${clips.length}` : "Making your clip";

  return (
    <Dialog title={title} onClose={() => { closed.current = true; onClose(); }}>
      {me && !me.user ? <><p className="mb-5">It’s free: 5 exports a month, no card. Your video stays open here.</p><SignIn popup onDone={() => {}} /></>
        : locked ? <div className="space-y-4"><p>The free plan exports the Loud and Clean styles. Creator has all five, with no Loudcut mark.</p><Link href="/pricing" className="btn btn-main w-full" target="_blank">See plans</Link><button className="btn btn-line w-full" onClick={onClose}>Choose another style</button></div>
        : (error as ApiError)?.code === "limit" ? <Limit message={error!.message} free={me?.plan === "free"} referral={me?.user?.referral} />
        : error ? <div className="space-y-4"><Notice>{error.message}</Notice><button className="btn btn-main w-full" onClick={() => void run()}>Try again</button></div>
        : one ? <Result done={one} usage={usage} />
        : finished ? <p>{clips.length} clips are in your downloads folder.</p>
        : <div>
            <Mouth state="chew" teeth={7} tooth="34px" className="h-36 rounded-[32px]"><div className="grid h-full place-items-center"><span className="display text-4xl text-milk tabular-nums">{Math.round(progress * 100)}%</span></div></Mouth>
            <p className="mt-4 text-[15px]" role="status">Keep this tab open. {usage?.watermark && "Free clips carry a small Loudcut mark."}</p>
          </div>}
    </Dialog>
  );
}

function Result({ done, usage }: { done: Done; usage?: { used: number; limit: number; watermark: boolean } }) {
  const [post, setPost] = useState(done.clip.post || done.clip.title), [copied, setCopied] = useState(false);
  const share = typeof navigator !== "undefined" && navigator.canShare?.({ files: [done.file] });
  return (
    <div className="space-y-4">
      <video src={done.url} controls playsInline className="mx-auto max-h-[42dvh] rounded-2xl bg-cola" />
      <div className="flex gap-3">
        <button className="btn btn-main flex-1" onClick={() => save(done.url, done.file.name)}>Download</button>
        {share && <button className="btn btn-line flex-1" onClick={() => void navigator.share({ files: [done.file], text: post }).catch(() => {})}>Share to an app</button>}
      </div>
      <label className="block font-medium">Text to post with it<textarea dir="auto" rows={3} className="field mt-1.5 py-3" value={post} onChange={(e) => { setPost(e.target.value); setCopied(false); }} /></label>
      <button className="btn btn-line btn-small" onClick={() => void navigator.clipboard.writeText(post).then(() => setCopied(true))}>{copied ? "Copied" : "Copy text"}</button>
      {usage && <p className="text-[15px] text-muted">{usage.used} of {usage.limit} exports used this month.{usage.watermark && <> <Link href="/pricing" target="_blank" className="underline underline-offset-4">Remove the mark</Link></>}</p>}
    </div>
  );
}

export function Limit({ message, free, referral }: { message: string; free: boolean; referral?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-4">
      <p>{message} They reset on the 1st.</p>
      {free && <><Link href="/pricing" target="_blank" className="btn btn-main w-full">See plans</Link>
        <p>Or invite a friend. When they export their first clip, you both get 2 more free exports every month.</p>
        <button className="btn btn-line w-full" onClick={() => void navigator.clipboard.writeText(`${location.origin}/?ref=${referral}`).then(() => setCopied(true))}>{copied ? "Link copied" : "Copy my invite link"}</button></>}
    </div>
  );
}
