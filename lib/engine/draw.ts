import type { Aspect, CaptionStyle, Clip, Word } from "./types";
import { crop, shotAt, type Plan } from "./reframe";
import { isFiller } from "./moments";

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Source = CanvasImageSource;

export const SIZES: Record<Aspect, [number, number]> = { "9:16": [1080, 1920], "4:5": [1080, 1350], "1:1": [1080, 1080], "16:9": [1920, 1080] };
export const FONTS: [string, string, string][] = [
  ["Bagel Fat One", "/fonts/bagel-fat-one-latin-400-normal.woff2", "400"],
  ["Bagel Fat One Ext", "/fonts/bagel-fat-one-latin-ext-400-normal.woff2", "400"],
  ["Onest", "/fonts/onest-latin-wght-normal.woff2", "100 900"],
  ["Onest Ext", "/fonts/onest-latin-ext-wght-normal.woff2", "100 900"],
  ["Baloo Bhaijaan 2", "/fonts/baloo-bhaijaan-2-arabic-700-normal.woff2", "700"],
];
const LOUD = `"Bagel Fat One","Bagel Fat One Ext","Baloo Bhaijaan 2","Onest",sans-serif`;
const PLAIN = `"Onest","Onest Ext","Baloo Bhaijaan 2",sans-serif`;

export async function loadFonts(target: FontFaceSet) {
  await Promise.all(FONTS.map(async ([name, url, weight]) => {
    const face = new FontFace(name, `url(${url})`, { weight });
    target.add(await face.load());
  }));
}

const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
export type Group = { words: Word[]; s: number; e: number };

/** Short groups that read in one glance and break where the speaker breathes. */
export function groupWords(words: Word[], maxWords: number, maxChars: number): Group[] {
  const out: Group[] = [];
  let now: Word[] = [];
  const push = () => { if (now.length) out.push({ words: now, s: now[0].s, e: now[now.length - 1].e }); now = []; };
  for (const w of words) {
    const last = now[now.length - 1];
    const chars = now.reduce((n, x) => n + x.t.length + 1, 0) + w.t.length;
    if (last && (now.length >= maxWords || chars > maxChars || w.s - last.e > 0.6 || /[.!?؟…]$/.test(last.t))) push();
    now.push(w);
  }
  push();
  // Hold each group until the next one starts, so captions don't flicker.
  out.forEach((g, i) => { const next = out[i + 1]; g.e = next && next.s - g.e < 0.7 ? next.s : g.e + 0.25; });
  return out;
}

const STYLES: Record<Exclude<CaptionStyle, "none">, { words: number; chars: number; size: number; font: string; weight: number }> = {
  loud: { words: 4, chars: 20, size: 104, font: LOUD, weight: 400 },
  clean: { words: 5, chars: 26, size: 78, font: PLAIN, weight: 800 },
  karaoke: { words: 7, chars: 34, size: 72, font: PLAIN, weight: 800 },
  single: { words: 1, chars: 40, size: 168, font: LOUD, weight: 400 },
  boxed: { words: 5, chars: 28, size: 72, font: PLAIN, weight: 700 },
};

export const captionGroups = (words: Word[], style: CaptionStyle, start: number, end: number) =>
  style === "none" ? [] : groupWords(words.filter((w) => w.e > start && w.s < end && !isFiller(w.t)), STYLES[style].words, STYLES[style].chars);

type Line = { items: { w: Word; width: number }[]; width: number };
const wrap = (ctx: Ctx, words: Word[], max: number, gap: number): Line[] => {
  const lines: Line[] = [{ items: [], width: 0 }];
  for (const w of words) {
    const width = ctx.measureText(w.t).width;
    let line = lines[lines.length - 1];
    if (line.items.length && line.width + gap + width > max) lines.push((line = { items: [], width: 0 }));
    line.width += (line.items.length ? gap : 0) + width;
    line.items.push({ w, width });
  }
  return lines;
};

function drawCaption(ctx: Ctx, group: Group, t: number, W: number, H: number, y: number, style: Exclude<CaptionStyle, "none">, accent: string) {
  const s = STYLES[style];
  const unit = Math.min(W, H) / 1080;
  let size = s.size * unit;
  const max = W * 0.86;
  ctx.save();
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.lineJoin = "round";
  const setFont = () => { ctx.font = `${s.weight} ${size}px ${s.font}`; };
  setFont();
  const widest = Math.max(...group.words.map((w) => ctx.measureText(w.t).width));
  if (widest > max) { size *= max / widest; setFont(); }
  const gap = size * 0.26;
  const lines = wrap(ctx, group.words, max, gap);
  const leading = size * (style === "boxed" ? 1.5 : 1.14);
  const height = lines.length * leading;
  const rtl = RTL.test(group.words.map((w) => w.t).join(""));

  // The whole group pops in once; the spoken word pops on top of that.
  const age = t - group.s;
  const enter = age < 0.14 ? 0.86 + 0.14 * easeOut(age / 0.14) : 1;
  ctx.translate(W / 2, y * H);
  ctx.scale(enter, enter);

  lines.forEach((line, i) => {
    const base = -height / 2 + (i + 0.78) * leading;
    let x = rtl ? line.width / 2 : -line.width / 2;
    if (style === "boxed") {
      ctx.fillStyle = "rgba(46,7,19,.88)";
      round(ctx, -line.width / 2 - size * 0.4, base - size * 1.02, line.width + size * 0.8, size * 1.42, size * 0.28);
      ctx.fill();
    }
    for (const { w, width } of line.items) {
      const left = rtl ? x - width : x;
      const active = t >= w.s && t < Math.max(w.e, w.s + 0.12);
      const said = t >= w.s;
      ctx.save();
      const pop = active ? 1 + 0.1 * (1 - easeOut(Math.min(1, (t - w.s) / 0.16))) + (style === "loud" ? 0.05 : 0) : 1;
      ctx.translate(left + width / 2, base - size * 0.35);
      ctx.scale(pop, pop);
      ctx.translate(-width / 2, size * 0.35);
      if (style === "loud" || style === "single") {
        ctx.strokeStyle = "#2E0713";
        ctx.lineWidth = size * 0.2;
        ctx.strokeText(w.t, 0, size * 0.045);
        ctx.fillStyle = active || style === "single" ? accent : "#FFF7FA";
        ctx.fillText(w.t, 0, 0);
      } else if (style === "karaoke") {
        shadow(ctx, size);
        ctx.fillStyle = said ? accent : "rgba(255,247,250,.72)";
        ctx.fillText(w.t, 0, 0);
      } else {
        if (style === "clean") shadow(ctx, size);
        ctx.fillStyle = active ? accent : "#FFF7FA";
        ctx.fillText(w.t, 0, 0);
      }
      ctx.restore();
      x += (rtl ? -1 : 1) * (width + gap);
    }
  });
  ctx.restore();
}

const easeOut = (k: number) => 1 - (1 - k) ** 3;
const shadow = (ctx: Ctx, size: number) => { ctx.shadowColor = "rgba(20,0,8,.75)"; ctx.shadowBlur = size * 0.28; ctx.shadowOffsetY = size * 0.05; };
export function round(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

function drawHeadline(ctx: Ctx, text: string, W: number, H: number, age: number) {
  if (!text.trim() || age > 4) return;
  const unit = Math.min(W, H) / 1080;
  const size = 58 * unit;
  ctx.save();
  ctx.globalAlpha = Math.min(1, age / 0.12) * Math.min(1, (4 - age) / 0.25);
  ctx.font = `800 ${size}px ${PLAIN}`;
  ctx.textBaseline = "alphabetic";
  const words = text.split(/\s+/).map((t) => ({ t, s: 0, e: 0 }));
  const lines = wrap(ctx, words, W * 0.74, size * 0.26).slice(0, 4);
  const rtl = RTL.test(text);
  const leading = size * 1.24, width = Math.max(...lines.map((l) => l.width));
  const top = H * (H > W ? 0.075 : 0.05), drop = (1 - easeOut(Math.min(1, age / 0.22))) * -40 * unit;
  ctx.translate(W / 2, top + drop);
  ctx.fillStyle = "#FFF7FA";
  round(ctx, -width / 2 - size * 0.55, 0, width + size * 1.1, lines.length * leading + size * 0.6, size * 0.45);
  ctx.fill();
  ctx.fillStyle = "#2E0713";
  ctx.textAlign = "center";
  ctx.direction = rtl ? "rtl" : "ltr";
  lines.forEach((l, i) => ctx.fillText(l.items.map((x) => x.w.t).join(" "), 0, size * 1.2 + i * leading));
  ctx.restore();
}

/** The brand mark, drawn as paths so it stays sharp and needs no image. */
export function drawMark(ctx: Ctx, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 200, size / 200);
  ctx.fillStyle = "#D3002D"; round(ctx, 0, 0, 200, 200, 52); ctx.fill();
  ctx.fillStyle = "#FFF7FA";
  for (const cx of [66, 134]) { ctx.beginPath(); ctx.arc(cx, 37, 11.5, 0, 7); ctx.fill(); }
  round(ctx, 19, 64, 162, 116, 36); ctx.clip();
  ctx.fillStyle = "#2E0713"; ctx.fillRect(19, 64, 162, 116);
  ctx.fillStyle = "#FFF7FA";
  [[19, 50], [52.6, 36], [86.2, 27], [119.8, 36], [153.4, 50]].forEach(([tx, h]) => {
    round(ctx, tx, 50, 27.6, h, 8.3); ctx.fill();
    round(ctx, tx, 194 - h, 27.6, h, 8.3); ctx.fill();
  });
  ctx.restore();
}

function drawWatermark(ctx: Ctx, W: number, H: number) {
  const u = Math.min(W, H) / 1080, size = 40 * u, y = H * (H > W ? 0.885 : 0.92);
  ctx.save();
  ctx.font = `800 ${size}px ${PLAIN}`;
  ctx.textBaseline = "middle";
  const label = "made with Loudcut", width = ctx.measureText(label).width + size * 1.75, x = (W - width) / 2;
  drawMark(ctx, x, y - size * 0.7, size * 1.4);
  shadow(ctx, size);
  ctx.fillStyle = "#FFF7FA";
  ctx.fillText(label, x + size * 1.75, y);
  ctx.restore();
}

export type Scene = { clip: Clip; plan: Plan | null; groups: Group[]; watermark: boolean; logo?: CanvasImageSource & { width: number; height: number } };

/** Draws one finished frame. The preview and the export both use this, so they always match. */
export function drawFrame(ctx: Ctx, src: Source, sw: number, sh: number, t: number, elapsed: number, scene: Scene) {
  const { clip, plan } = scene;
  const [W, H] = SIZES[clip.aspect];
  ctx.imageSmoothingQuality = "high";
  const layout = plan?.layout ?? "fit";
  if (clip.aspect === "16:9" && sw / sh > 1.7) {
    ctx.drawImage(src, 0, 0, sw, sh, 0, 0, W, H);
  } else if (layout === "split" && plan && plan.people.length === 2) {
    const wide = W > H;
    const [cw, ch] = wide ? [W / 2, H] : [W, H / 2];
    plan.people.forEach((path, i) => {
      const c = crop(shotAt(path, t), sw, sh, cw / ch, 1.8);
      ctx.drawImage(src, c.x, c.y, c.w, c.h, wide ? i * cw : 0, wide ? 0 : i * ch, cw, ch);
    });
    ctx.fillStyle = "#FFF7FA";
    if (wide) ctx.fillRect(W / 2 - 4, 0, 8, H); else ctx.fillRect(0, H / 2 - 4, W, 8);
  } else if (layout === "fit") {
    // Blurred copy behind, whole picture in front. Drawn tiny then scaled, which is far cheaper than a filter.
    const small = scratch(Math.round(W / 30), Math.round(H / 30));
    const c = crop({ t, x: 0.5, y: 0.5, h: 1, cut: false }, sw, sh, W / H, 1);
    small.ctx.imageSmoothingQuality = "high";
    small.ctx.drawImage(src, c.x, c.y, c.w, c.h, 0, 0, small.canvas.width, small.canvas.height);
    ctx.drawImage(small.canvas, 0, 0, W, H);
    ctx.fillStyle = "rgba(46,7,19,.35)";
    ctx.fillRect(0, 0, W, H);
    const k = Math.min(W / sw, H / sh);
    ctx.drawImage(src, 0, 0, sw, sh, (W - sw * k) / 2, (H - sh * k) / 2, sw * k, sh * k);
  } else {
    const c = crop(shotAt(plan?.people[0], t), sw, sh, W / H);
    ctx.drawImage(src, c.x, c.y, c.w, c.h, 0, 0, W, H);
  }
  drawHeadline(ctx, clip.headline, W, H, elapsed);
  if (clip.captions !== "none") {
    const group = scene.groups.find((g) => t >= g.s - 0.02 && t < g.e);
    // In a split view the captions sit on the seam, where they cover neither face.
    const y = layout === "split" && H > W && Math.abs(clip.captionY - 0.68) < 0.01 ? 0.5 : clip.captionY;
    if (group) drawCaption(ctx, group, t, W, H, y, clip.captions, clip.accent);
  }
  if (scene.logo) {
    const box = Math.min(W, H) * 0.15, k = Math.min(box / scene.logo.width, box / scene.logo.height);
    ctx.drawImage(scene.logo, W * 0.055, H * (H > W ? 0.045 : 0.05), scene.logo.width * k, scene.logo.height * k);
  }
  if (scene.watermark) drawWatermark(ctx, W, H);
}

let pad: { canvas: OffscreenCanvas; ctx: OffscreenCanvasRenderingContext2D } | undefined;
function scratch(w: number, h: number) {
  if (!pad || pad.canvas.width !== w || pad.canvas.height !== h) {
    const canvas = new OffscreenCanvas(w, h);
    pad = { canvas, ctx: canvas.getContext("2d")! };
  }
  return pad;
}
