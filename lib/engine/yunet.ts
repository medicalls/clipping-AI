import type { Face } from "./types";

export const SIZE = 640;

/** Turns YuNet's raw outputs (one grid per stride) into faces measured in input pixels. */
export function decode(out: Record<string, { data: ArrayLike<number> }>, threshold = 0.7) {
  const faces: Face[] = [];
  for (const stride of [8, 16, 32]) {
    const cols = SIZE / stride;
    const cls = out[`cls_${stride}`].data, obj = out[`obj_${stride}`].data, box = out[`bbox_${stride}`].data;
    for (let i = 0; i < cols * cols; i++) {
      const score = Math.sqrt(Math.max(0, Math.min(1, cls[i])) * Math.max(0, Math.min(1, obj[i])));
      if (score < threshold) continue;
      const cx = ((i % cols) + box[i * 4]) * stride, cy = (Math.floor(i / cols) + box[i * 4 + 1]) * stride;
      const w = Math.exp(box[i * 4 + 2]) * stride, h = Math.exp(box[i * 4 + 3]) * stride;
      faces.push({ x: cx - w / 2, y: cy - h / 2, w, h, score });
    }
  }
  faces.sort((a, b) => b.score - a.score);
  const keep: Face[] = [];
  for (const f of faces) if (!keep.some((k) => iou(k, f) > 0.3)) keep.push(f);
  return keep;
}

function iou(a: Face, b: Face) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / (a.w * a.h + b.w * b.h - w * h);
}
