import type { Face, FaceSample, Layout } from "./types";

export type Shot = { t: number; x: number; y: number; h: number; cut: boolean };
export type Plan = { layout: Layout; people: Shot[][] };

type Person = { x: number; y: number; h: number; seen: number; shots: (Shot & { size: number })[] };

/** Groups detections into people by position, then smooths a camera path for each. */
export function plan(samples: FaceSample[], wanted: Layout | "auto" = "auto"): Plan {
  const people: Person[] = [];
  let cut = false;
  for (const s of samples) {
    cut ||= s.cut;
    const free = new Set(people);
    for (const f of [...s.faces].sort((a, b) => b.w * b.h - a.w * a.h)) {
      const cx = f.x + f.w / 2, cy = f.y + f.h / 2;
      let who: Person | undefined, near = cut ? 0.25 : 0.14;
      for (const p of free) {
        const d = Math.hypot(p.x - cx, p.y - cy);
        if (d < near) { near = d; who = p; }
      }
      if (!who) people.push((who = { x: cx, y: cy, h: f.h, seen: 0, shots: [] }));
      free.delete(who);
      Object.assign(who, { x: cx, y: cy, h: f.h });
      who.seen++;
      who.shots.push({ t: s.t, x: cx, y: cy, h: f.h, cut, size: f.w * f.h });
    }
    if (s.faces.length) cut = false;
  }
  const real = people.filter((p) => p.seen >= Math.max(2, samples.length * 0.2)).sort((a, b) => weight(b) - weight(a));
  const together = real.length >= 2 ? overlap(real[0], real[1]) / Math.max(1, samples.length) : 0;
  const layout: Layout = wanted !== "auto" ? wanted : !people.length ? "fit" : together > 0.55 ? "split" : "follow";

  if (layout === "split" && real.length >= 2) {
    const two = real.slice(0, 2).sort((a, b) => a.x - b.x);
    return { layout, people: two.map((p) => smooth(p.shots)) };
  }
  // Follow the largest face at each moment, but stay with the same person unless another is clearly bigger.
  const path: Shot[] = [];
  let current: Person | undefined;
  for (const s of samples) {
    const here = people.map((p) => ({ p, shot: p.shots.find((x) => x.t === s.t) })).filter((x) => x.shot);
    if (!here.length) continue;
    const biggest = here.reduce((a, b) => (b.shot!.size > a.shot!.size ? b : a));
    const same = here.find((x) => x.p === current);
    const pick = same && same.shot!.size > biggest.shot!.size * 0.55 ? same : biggest;
    path.push({ ...pick.shot!, cut: pick.shot!.cut || (current !== undefined && current !== pick.p) });
    current = pick.p;
  }
  return { layout: layout === "split" ? "follow" : layout, people: path.length ? [smooth(path)] : [] };
}

const weight = (p: Person) => p.shots.reduce((n, s) => n + Math.sqrt(s.size), 0);
const overlap = (a: Person, b: Person) => { const t = new Set(a.shots.map((s) => s.t)); return b.shots.filter((s) => t.has(s.t)).length; };

/** A person holds the camera still until the face really moves, and cuts instead of whipping across the frame. */
function smooth(shots: Shot[]): Shot[] {
  let x = shots[0].x, y = shots[0].y, h = shots[0].h, moving = false;
  return shots.map((s, i) => {
    const jump = i === 0 || s.cut || Math.abs(s.x - x) > 0.22;
    if (jump) { x = s.x; y = s.y; h = s.h; moving = false; }
    else {
      if (Math.abs(s.x - x) > 0.035) moving = true;
      if (Math.abs(s.x - x) < 0.008) moving = false;
      if (moving) x += (s.x - x) * 0.35;
      y += (s.y - y) * 0.12;
      h += (s.h - h) * 0.1;
    }
    return { t: s.t, x, y, h, cut: jump && i > 0 };
  });
}

export function shotAt(path: Shot[] | undefined, t: number): Shot {
  if (!path?.length) return { t, x: 0.5, y: 0.45, h: 0.3, cut: false };
  let lo = 0, hi = path.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (path[m].t <= t) lo = m; else hi = m - 1; }
  const a = path[lo], b = path[lo + 1];
  if (!b || b.cut || t <= a.t) return a;
  const k = Math.min(1, (t - a.t) / (b.t - a.t));
  return { t, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, h: a.h + (b.h - a.h) * k, cut: false };
}

/** Crop in source pixels with the target shape, face in the upper middle, zoomed in when the face is small. */
export function crop(shot: Shot, sw: number, sh: number, aspect: number, maxZoom = 1.45) {
  let w = Math.min(sw, sh * aspect), h = w / aspect;
  if (h > sh) { h = sh; w = h * aspect; }
  const zoom = Math.max(1, Math.min(maxZoom, (0.27 * h) / Math.max(1, shot.h * sh)));
  w /= zoom; h /= zoom;
  const x = Math.max(0, Math.min(sw - w, shot.x * sw - w / 2));
  const y = Math.max(0, Math.min(sh - h, shot.y * sh - h * 0.4));
  return { x, y, w, h };
}

export type { Face };
