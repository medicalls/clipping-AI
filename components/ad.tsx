"use client";
import { msg } from "@/lib/msg";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, refreshMe, track, useConfig, useMe } from "@/lib/api";
import { cutOut } from "@/lib/engine";
import type { Music } from "@/lib/engine/music";
import type { Aspect, CaptionStyle, Card, Look } from "@/lib/engine/types";
import { VOICE_LANGS, VOICES } from "@/lib/engine/voice";
import { handOff } from "@/lib/handoff";
import { Link, useLang, usePlace, useT } from "@/lib/i18n";
import { dataUrl, makeVideo, readable, shrinkPhoto, type MakeScene } from "@/lib/make";
import { FREE_STYLES, PLANS } from "@/lib/plans";
import { Dialog } from "./dialog";
import { fileName, Limit, save } from "./export";
import { STYLE_NAMES } from "./landing";
import { Mouth } from "./mouth";
import { Notice } from "./shell";
import { SignIn } from "./signin";

type Photo = { id: string; blob: Blob; url: string; cutout?: Blob; cutUrl?: string; mode: "set" | "full"; ai?: boolean; video?: boolean };
type Row = { id: string; say: string; photo: number; sticker: string };
type Script = { hooks: string[]; scenes: { say: string; photo: number; sticker: string }[]; card: Card; post: string };
type Made = { hook: string; blob: Blob; url: string; key: string };

const FORMATS = [["problem", msg("Problem, then answer"), msg("Names an annoyance, then shows what fixes it")], ["demo", msg("Demonstration"), msg("Walks through what it does")], ["reasons", msg("Three reasons"), msg("Counts them out loud")], ["story", msg("Maker’s story"), msg("Why this product exists")], ["gift", msg("Gift idea"), msg("Who it suits and why")], ["compare", msg("Old way, new way"), msg("Without naming a rival")]] as const;
const TONES = [["friendly", msg("Friendly")], ["excited", msg("Excited")], ["calm and premium", msg("Calm and premium")], ["funny", msg("Funny")], ["direct, no small talk", msg("Straight to the point")]] as const;
const PLACES = [["hand", msg("In someone’s hands")], ["use", msg("Someone using it")], ["desk", msg("On a desk")], ["kitchen", msg("In a kitchen")], ["bathroom", msg("In a bathroom")], ["outside", msg("Outdoors")], ["cafe", msg("In a cafe")], ["gift", msg("As a gift")]] as const;
export const MUSIC: [Music, string][] = [["bounce", msg("Bouncy")], ["drive", msg("Driving")], ["calm", msg("Calm")], ["none", msg("None")]];
const row = (say = "", photo = 0, sticker = ""): Row => ({ id: crypto.randomUUID(), say, photo, sticker });
const chip = (on: boolean) => `btn btn-small ${on ? "bg-gum text-cola" : "btn-dark"}`;

export function Ad() {
  const t = useT(), ui = useLang(), at = usePlace(), router = useRouter(), me = useMe(), config = useConfig(), rights = PLANS[me?.plan ?? "free"], kit = rights.brandKits ? me?.user?.profile.kits?.[0] : undefined;
  const [photos, setPhotos] = useState<Photo[]>([]), [product, setProduct] = useState(""), [facts, setFacts] = useState(""), [offer, setOffer] = useState(""), [audience, setAudience] = useState(""), [mine, setMine] = useState(false);
  const [format, setFormat] = useState("problem"), [tone, setTone] = useState("friendly"), [seconds, setSeconds] = useState(20), [lang, setLang] = useState<string>(ui), [aspect, setAspect] = useState<Aspect>("9:16");
  const [voice, setVoice] = useState("F2"), [captions, setCaptions] = useState<CaptionStyle>("loud"), [music, setMusic] = useState<Music>("bounce"), [look, setLook] = useState<Look>("none"), [accent, setAccent] = useState("#FFE14A");
  const [rows, setRows] = useState<Row[]>(), [hooks, setHooks] = useState<string[]>([]), [chosen, setChosen] = useState<string[]>([]), [card, setCard] = useState<Card>({ title: "", button: "" }), [post, setPost] = useState("");
  const [busy, setBusy] = useState(""), [error, setError] = useState<ApiError | Error>(), [signin, setSignin] = useState<"write" | "picture">(), [placing, setPlacing] = useState<Photo>(), [work, setWork] = useState<{ label: string; ratio: number }>(), [made, setMade] = useState<Made[]>([]);
  const stop = useRef(false), video = useRef<HTMLInputElement>(null);
  useEffect(() => { if (kit) setAccent(kit.accent); }, [kit?.id]); // eslint-disable-line
  const fail = (e: unknown) => setError(e as Error);

  const add = async (files: FileList | null) => {
    setError(undefined);
    for (const f of [...(files ?? [])].slice(0, 8 - photos.length)) {
      try {
        await readable(f);
        const p: Photo = { id: crypto.randomUUID(), blob: f, url: URL.createObjectURL(f), mode: "full", video: f.type.startsWith("video/") };
        setPhotos((l) => [...l, p]);
        if (!p.video) cutOut({ file: f }).then(({ cutout, share }) => setPhotos((l) => l.map((x) => (x.id === p.id ? { ...x, cutout, cutUrl: URL.createObjectURL(cutout), mode: share < 0.7 && !x.ai ? "set" : "full" } : x)))).catch(() => {});
      } catch (e) { fail(e); }
    }
  };
  const write = async () => {
    setError(undefined);
    if (!photos.length) return fail(new Error(msg("Add at least one photo of the product.")));
    if (!mine) return fail(new Error(msg("Confirm that you may use these pictures first.")));
    if (!me?.user) return setSignin("write");
    setBusy("write");
    try {
      const s = await api<Script>("/ai/ad", { product, facts, offer, audience, format, tone, seconds, lang, photos: photos.length });
      const lead = s.scenes[0].say, all = [...new Set([lead, ...s.hooks])].slice(0, 4);
      setHooks(all); setChosen([all[0]]); setRows(s.scenes.slice(1).map((x) => row(x.say, x.photo, x.sticker))); setCard(s.card); setPost(s.post); setMade([]);
      track("ad");
    } catch (e) { fail(e); if ((e as ApiError).code === "ai-off") byHand(); }
    setBusy("");
  };
  const byHand = () => { setHooks([""]); setChosen([""]); setRows([row(), row()]); setCard({ title: product, button: "" }); };

  const make = async () => {
    setError(undefined); stop.current = false; setMade([]);
    const list = chosen.filter((h) => h.trim()), body = rows!.filter((r) => r.say.trim());
    if (!list.length) return fail(new Error(msg("Write or pick an opening line first.")));
    try {
      const picture = photos.find((p) => p.cutout) ?? photos.find((p) => !p.video), cover = picture ? await dataUrl(picture.cutout ? await shrinkPhoto(picture.cutout, 700) : await shrinkPhoto(picture.blob, 700)) : undefined;
      const scene = (say: string, i: number, sticker = ""): MakeScene => { const p = photos[Math.min(i, photos.length - 1)], set = p.mode === "set" && !!p.cutout; return { say, picture: set ? p.cutout : p.blob, cutout: set, sticker: sticker.trim() || undefined }; };
      for (let i = 0; i < list.length; i++) {
        const front = list.length > 1 ? `${t("Version {n} of {all}", { n: i + 1, all: list.length })}: ` : "";
        const blob = await makeVideo([scene(list[i], i), ...body.map((r) => scene(r.say, r.photo, r.sticker))], {
          lang, voice, title: product, captions, accent, aspect, watermark: rights.watermark, logo: kit?.logo ?? undefined, music, look, max: 90, card: { ...card, picture: cover }, label: photos.some((p) => p.ai) ? t("Made with AI") : undefined,
        }, (label, ratio) => setWork({ label: front + t(label), ratio: (i + ratio) / list.length }), () => stop.current);
        if (!blob) break;
        setMade((m) => [...m, { hook: list[i], blob, url: URL.createObjectURL(blob), key: crypto.randomUUID() }]);
      }
    } catch (e) { fail(e); }
    setWork(undefined);
  };
  const change = (id: string, p: Partial<Row>) => setRows((r) => r?.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const drop = (id: string) => { const i = photos.findIndex((p) => p.id === id); setPhotos(photos.filter((p) => p.id !== id)); setRows((r) => r?.map((x) => ({ ...x, photo: Math.max(0, x.photo > i ? x.photo - 1 : x.photo === i ? 0 : x.photo) }))); };
  const box = "rounded-frame bg-cola-2 p-5 sm:p-7", err = error && ((error as ApiError).code === "limit" ? <div className="rounded-2xl bg-milk p-5 text-cola"><Limit message={error.message} free={false} /><Link href="/pricing" target="_blank" className="btn btn-main mt-4 w-full">{t("See plans")}</Link></div> : <Notice>{t(error.message)}</Notice>);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-4 pb-24 sm:px-6 sm:pt-8">
      <h1 className="display max-w-4xl text-4xl sm:text-6xl">{t("Show me what you sell")}</h1>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3"><p className="max-w-xl text-lg text-milk/85">{t("Add photos of your product. I write the ad, read it out loud and cut it to music.")}</p>
        <button className="min-h-11 underline underline-offset-4" onClick={() => video.current?.click()}>{t("I already have a product video")}</button>
        <input ref={video} type="file" accept="video/*,.mkv,.mov" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { handOff(f, "remake"); router.push(at("/studio")); } }} /></div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px] lg:gap-8">
        <div className="min-w-0 space-y-6">
          <section className={box} aria-label={t("Photos")}>
            <div className="thin-scroll flex gap-3 overflow-x-auto pb-1">
              {photos.map((p, i) => (
                <figure key={p.id} className="w-36 shrink-0">
                  <div className={`grid aspect-[3/4] place-items-center overflow-hidden rounded-2xl ${p.mode === "set" ? "bg-gum" : "bg-cola"}`}>{p.video ? <video src={p.url} muted playsInline preload="metadata" className="size-full object-cover" /> : <img src={p.mode === "set" && p.cutUrl ? p.cutUrl : p.url} alt={t("Photo {n}", { n: i + 1 })} className={p.mode === "set" ? "max-h-full max-w-full object-contain p-3" : "size-full object-cover"} />}</div>
                  <figcaption className="mt-1.5 text-[14px]">
                    {p.cutUrl && <button className="min-h-9 underline underline-offset-4" onClick={() => setPhotos(photos.map((x) => (x.id === p.id ? { ...x, mode: x.mode === "set" ? "full" : "set" } : x)))}>{p.mode === "set" ? t("Keep its background") : t("Cut it out")}</button>}
                    {!p.video && !p.ai && config?.pictures && <button className="block min-h-9 text-start text-lemon underline underline-offset-4" onClick={() => (me?.user ? setPlacing(p) : setSignin("picture"))}>{t("Put it in a scene")}</button>}
                    <button className="block min-h-9 text-milk/80 underline underline-offset-4" onClick={() => drop(p.id)}>{t("Remove")}</button>
                  </figcaption>
                </figure>
              ))}
              {photos.length < 8 && <label className={`grid cursor-pointer place-items-center rounded-2xl border-3 border-dashed border-gum/50 text-center font-semibold hover:border-gum focus-within:border-gum ${photos.length ? "aspect-[3/4] w-36 shrink-0 self-start px-3" : "min-h-52 w-full px-6 text-lg"}`}><span>{photos.length ? t("Add another") : t("Add photos or short videos of your product")}</span><input type="file" multiple accept="image/*,video/*" className="sr-only" onChange={(e) => { void add(e.target.files); e.target.value = ""; }} /></label>}
            </div>
            <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-[15px]"><input type="checkbox" className="size-5 shrink-0 accent-gum" checked={mine} onChange={(e) => setMine(e.target.checked)} />{t("These pictures are mine, or I have permission to use them in ads.")}</label>
          </section>

          {!rows ? (
            <form className={`${box} space-y-5`} onSubmit={(e) => { e.preventDefault(); void write(); }}>
              <label className="block font-bold">{t("What is it?")}<input dir="auto" required maxLength={120} className="field mt-2 font-normal" value={product} onChange={(e) => setProduct(e.target.value)} placeholder={t("Orange peel soap bar")} /></label>
              <label className="block font-bold">{t("What’s true and good about it?")}<textarea dir="auto" required minLength={10} rows={4} maxLength={1200} className="field mt-2 py-3 font-normal" value={facts} onChange={(e) => setFacts(e.target.value)} placeholder={t("Handmade in small batches, lasts six weeks, no palm oil, smells of real orange")} /></label>
              <div className="grid gap-5 sm:grid-cols-2">
                <label className="block font-bold">{t("Price or offer")}<input dir="auto" maxLength={80} className="field mt-2 font-normal" value={offer} onChange={(e) => setOffer(e.target.value)} placeholder={t("$9, two for $15")} /></label>
                <label className="block font-bold">{t("Who buys it?")}<input dir="auto" maxLength={200} className="field mt-2 font-normal" value={audience} onChange={(e) => setAudience(e.target.value)} placeholder={t("People with dry hands")} /></label>
              </div>
              <fieldset><legend className="mb-2 font-bold">{t("Kind of ad")}</legend><div className="grid gap-2 sm:grid-cols-3">{FORMATS.map(([id, n, d]) => <button type="button" key={id} aria-pressed={format === id} onClick={() => setFormat(id)} className={`rounded-2xl p-3.5 text-start ${format === id ? "bg-gum text-cola" : "bg-cola hover:bg-[#5d2333]"}`}><b className="block">{t(n)}</b><span className="text-[14px] leading-snug">{t(d)}</span></button>)}</div></fieldset>
              <div className="flex flex-wrap gap-x-8 gap-y-5">
                <fieldset><legend className="mb-2 font-bold">{t("Length")}</legend><div className="flex flex-wrap gap-2">{[10, 15, 20, 30, 45, 60].map((n) => <button type="button" key={n} aria-pressed={seconds === n} onClick={() => setSeconds(n)} className={`btn btn-small ${seconds === n ? "bg-gum text-cola" : "bg-cola hover:bg-[#5d2333]"}`}>{t("{n} s", { n })}</button>)}</div></fieldset>
                <label className="font-bold">{t("Tone")}<select className="field mt-2 !bg-cola font-normal" value={tone} onChange={(e) => setTone(e.target.value)}>{TONES.map(([v, n]) => <option key={v} value={v}>{t(n)}</option>)}</select></label>
                <label className="font-bold">{t("Language")}<select className="field mt-2 !bg-cola font-normal" value={lang} onChange={(e) => setLang(e.target.value)}>{VOICE_LANGS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
              </div>
              {err}
              <div className="flex flex-wrap items-center gap-4"><button className="btn btn-main min-h-14 px-8 text-lg" disabled={!!busy}>{busy ? t("Writing") : t("Write my ad")}</button><button type="button" className="min-h-11 underline underline-offset-4" onClick={() => (photos.length ? byHand() : fail(new Error(msg("Add at least one photo of the product."))))}>{t("I’ll write it myself")}</button></div>
            </form>
          ) : (
            <section className={`${box} space-y-5`} aria-label={t("Script")}>
              <div className="flex items-start justify-between gap-4"><div><h2 className="text-xl font-bold">{t("Opening lines")}</h2><p className="mt-1 text-[15px] text-milk/85">{t("Tick several to get one version of the ad for each, so you can test which one sells.")}</p></div><button className="btn btn-small shrink-0 bg-cola hover:bg-[#5d2333]" onClick={() => { setRows(undefined); setMade([]); }}>{t("Start over")}</button></div>
              <ul className="space-y-2">{hooks.map((h, i) => <li key={i} className="flex items-center gap-3"><input type="checkbox" aria-label={t("Use opening line {n}", { n: i + 1 })} className="size-5 shrink-0 accent-gum" checked={chosen.includes(h)} onChange={(e) => setChosen(e.target.checked ? [...chosen, h] : chosen.filter((x) => x !== h))} /><input dir="auto" aria-label={t("Opening line {n}", { n: i + 1 })} maxLength={160} className="field !bg-cola" value={h} onChange={(e) => { const v = e.target.value; setHooks(hooks.map((x, k) => (k === i ? v : x))); setChosen(chosen.map((x) => (x === h ? v : x))); }} /></li>)}</ul>
              <h2 className="text-xl font-bold">{t("Scenes")}</h2>
              <ol className="space-y-3">{rows.map((r, i) => (
                <li key={r.id} className="rounded-2xl bg-cola p-3">
                  <div className="flex gap-3">
                    <div className="thin-scroll grid max-h-36 w-16 shrink-0 gap-1.5 overflow-y-auto" role="group" aria-label={t("Picture for scene {n}", { n: i + 1 })}>{photos.map((p, k) => <button key={p.id} aria-pressed={r.photo === k} aria-label={t("Photo {n}", { n: k + 1 })} onClick={() => change(r.id, { photo: k })} className={`h-16 w-16 overflow-hidden rounded-lg border-3 ${r.photo === k ? "border-gum" : "border-transparent opacity-60"}`}>{p.video ? <video src={p.url} muted preload="metadata" className="size-full object-cover" /> : <img src={p.url} alt="" className="size-full object-cover" />}</button>)}</div>
                    <div className="min-w-0 flex-1 space-y-2"><textarea dir="auto" rows={3} maxLength={400} aria-label={t("Scene {n}, spoken words", { n: i + 1 })} className="w-full resize-y rounded-lg bg-cola-2 p-3 leading-snug focus:outline-2 focus:outline-gum" value={r.say} onChange={(e) => change(r.id, { say: e.target.value })} />
                      <div className="flex items-center gap-3"><input dir="auto" aria-label={t("Sticker for scene {n}", { n: i + 1 })} maxLength={28} placeholder={t("Sticker, such as a price")} className="field !min-h-10 text-[15px]" value={r.sticker} onChange={(e) => change(r.id, { sticker: e.target.value })} />{rows.length > 1 && <button className="min-h-10 text-[15px] underline underline-offset-4" onClick={() => setRows(rows.filter((x) => x.id !== r.id))}>{t("Remove")}</button>}</div></div>
                  </div>
                </li>))}</ol>
              {rows.length < 14 && <button className="btn btn-small bg-cola hover:bg-[#5d2333]" onClick={() => setRows([...rows, row("", rows.length % photos.length)])}>{t("Add a scene")}</button>}
              <div className="grid gap-4 sm:grid-cols-2"><label className="block font-bold">{t("Last screen")}<input dir="auto" maxLength={60} className="field mt-2 !bg-cola font-normal" value={card.title} onChange={(e) => setCard({ ...card, title: e.target.value })} /></label><label className="block font-bold">{t("Button text")}<input dir="auto" maxLength={34} className="field mt-2 !bg-cola font-normal" value={card.button} onChange={(e) => setCard({ ...card, button: e.target.value })} placeholder={t("Shop at soap.example")} /></label></div>
              <p className="text-[14px] text-milk/80">{t("Check every claim before you post. Ads with made-up reviews or results are against the law in many countries.")}</p>
            </section>
          )}
        </div>

        <section aria-label={t("Style")} className="space-y-6 lg:sticky lg:top-4 lg:self-start">
          {work && <div><Mouth state="chew" teeth={7} tooth="34px" className="h-48 rounded-[32px] !bg-cola-2"><div className="grid h-full place-items-center"><span className="display text-5xl tabular-nums">{Math.round(work.ratio * 100)}%</span></div></Mouth><div className="mt-3 flex items-center justify-between gap-3"><p role="status">{work.label}</p><button className="btn btn-dark btn-small" onClick={() => { stop.current = true; setWork(undefined); }}>{t("Stop")}</button></div></div>}
          {made.map((m) => <Result key={m.key} made={m} product={product} post={post} many={made.length > 1} />)}
          {rows && <>{err}{!work && <button className={`btn w-full ${made.length ? "btn-dark" : "btn-main min-h-14 text-lg"}`} onClick={() => void make()}>{made.length ? t("Make it again") : chosen.length > 1 ? t("Make {n} versions", { n: chosen.length }) : t("Make the ad")}</button>}</>}
          <label className="block font-bold">{t("Voice")}<select className="field mt-2 font-normal" value={voice} onChange={(e) => setVoice(e.target.value)}>{VOICES.map(([v, n]) => <option key={v} value={v}>{t(n)}</option>)}</select></label>
          <Choice title={t("Music")} list={MUSIC} value={music} onPick={setMusic} />
          <Choice title={t("Shape")} list={(["9:16", "4:5", "1:1", "16:9"] as Aspect[]).map((a) => [a, a])} value={aspect} onPick={setAspect} />
          <Choice title={t("Captions")} list={STYLE_NAMES.filter(([id]) => rights.allStyles || FREE_STYLES.includes(id))} value={captions} onPick={setCaptions} />
          <Choice title={t("Look")} list={[["none", msg("Natural")], ["warm", msg("Warm")], ["cool", msg("Cool")], ["vivid", msg("Vivid")]] as [Look, string][]} value={look} onPick={setLook} />
          <label className="flex items-center gap-3 font-bold">{t("Main color")}<input type="color" className="h-11 w-14 rounded-lg" value={accent} onChange={(e) => setAccent(e.target.value)} /></label>
          <p className="text-[14px] text-milk/80">{t("The voice is synthetic. TikTok, Instagram and YouTube ask you to label that when you post.")}</p>
        </section>
      </div>
      {signin && <Dialog title={signin === "write" ? t("Sign in to write an ad") : t("Sign in to make a picture")} onClose={() => setSignin(undefined)}><p className="mb-5">{t("It’s free. One product ad a month, no card.")}</p><SignIn popup onDone={() => { const w = signin; setSignin(undefined); if (w === "write") void write(); }} /></Dialog>}
      {placing && <Place photo={placing} product={product} aspect={aspect} onClose={() => setPlacing(undefined)} onDone={(blob) => { const p: Photo = { id: crypto.randomUUID(), blob, url: URL.createObjectURL(blob), mode: "full", ai: true }; setPhotos((l) => [...l, p].slice(0, 8)); setPlacing(undefined); void refreshMe(); }} />}
    </div>
  );
}

export function Choice<V extends string>({ title, list, value, onPick }: { title: string; list: [V, string][]; value: V; onPick: (v: V) => void }) {
  const t = useT();
  return <div role="group" aria-label={title}><h2 className="mb-2 font-bold">{title}</h2><div className="flex flex-wrap gap-2">{list.map(([id, n]) => <button type="button" key={id} aria-pressed={value === id} className={chip(value === id)} onClick={() => onPick(id)}>{t(n)}</button>)}</div></div>;
}

/** Asks the picture model to photograph the product somewhere real. */
function Place({ photo, product, aspect, onClose, onDone }: { photo: Photo; product: string; aspect: Aspect; onClose: () => void; onDone: (b: Blob) => void }) {
  const t = useT(), me = useMe();
  const [place, setPlace] = useState("hand"), [extra, setExtra] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const go = async () => {
    setBusy(true); setError("");
    try {
      const form = new FormData();
      form.append("photo", await shrinkPhoto(photo.cutout ?? photo.blob, 510, "image/png").then((b) => (b.size < 580_000 ? b : shrinkPhoto(photo.blob, 510, "image/jpeg"))), "photo");
      form.append("place", place); form.append("extra", extra); form.append("product", product); form.append("aspect", aspect);
      const { image } = await api<{ image: string }>("/ai/picture", form);
      const bytes = Uint8Array.from(atob(image), (c) => c.charCodeAt(0));
      onDone(new Blob([bytes], { type: bytes[0] === 0x89 ? "image/png" : "image/jpeg" }));
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <Dialog title={t("Put it in a scene")} onClose={onClose}>
      <p className="mb-4">{t("AI makes a new photo of your product. Look closely before you use it: labels and small details can change.")}</p>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label={t("Scene")}>{PLACES.map(([id, n]) => <button key={id} aria-pressed={place === id} onClick={() => setPlace(id)} className={`min-h-12 rounded-control px-3 font-semibold ${place === id ? "bg-cola text-milk" : "bg-gum-soft hover:bg-gum"}`}>{t(n)}</button>)}</div>
      <label className="mt-4 block font-medium">{t("Anything else, in English if you can")}<input maxLength={200} className="field mt-1.5" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder={t("morning light, a woman in her fifties")} /></label>
      {error && <div className="mt-4"><Notice>{t(error)}</Notice></div>}
      <button className="btn btn-main mt-5 w-full" disabled={busy} onClick={() => void go()}>{busy ? t("Making the picture") : t("Make the picture")}</button>
      {me?.user && <p className="mt-3 text-[15px] text-muted">{t("{used} of {limit} AI pictures used this month.", me.pictures)}</p>}
    </Dialog>
  );
}

function Result({ made, product, post, many }: { made: Made; product: string; post: string; many: boolean }) {
  const t = useT(), [error, setError] = useState<ApiError>(), [saved, setSaved] = useState(false), [signin, setSignin] = useState(false), [text, setText] = useState(post);
  const download = async () => {
    setError(undefined);
    try { await api("/exports", { kind: "ad", key: made.key }); save(made.url, fileName(many ? `${product} ${made.hook}` : product)); setSaved(true); void refreshMe(); }
    catch (e) { if ((e as ApiError).status === 401) setSignin(true); else setError(e as ApiError); }
  };
  return (
    <div className="space-y-3">
      <video src={made.url} controls playsInline className="mx-auto max-h-[56dvh] w-full rounded-2xl bg-cola-2" />
      {many && <p dir="auto" className="font-semibold">{made.hook}</p>}
      <button className="btn btn-main w-full" onClick={() => void download()}>{saved ? t("Download again") : t("Download")}</button>
      {error && <div className="rounded-2xl bg-milk p-4 text-cola">{t(error.message)}{error.code === "limit" && <> <Link href="/pricing" target="_blank" className="underline underline-offset-4">{t("See plans")}</Link></>}</div>}
      {saved && <label className="block font-bold">{t("Text to post with it")}<textarea dir="auto" rows={3} className="field mt-2 py-3 font-normal" value={text} onChange={(e) => setText(e.target.value)} /></label>}
      {signin && <Dialog title={t("Sign in to download")} onClose={() => setSignin(false)}><p className="mb-5">{t("It’s free. Your video stays open here.")}</p><SignIn popup onDone={() => { setSignin(false); void download(); }} /></Dialog>}
    </div>
  );
}
