import type { Ctx } from "./draw";
import { round } from "./draw";

// A talking mouth in the brand's colors, for scenes without a picture. It opens with the voice.
const LOOKS = [
  { back: "#FF9ECF", mouth: "#2E0713", tooth: "#FFF7FA" }, { back: "#D3002D", mouth: "#2E0713", tooth: "#FFF7FA" },
  { back: "#2E0713", mouth: "#D3002D", tooth: "#FFF7FA" }, { back: "#FFE3F1", mouth: "#A80024", tooth: "#FFF7FA" },
];
const HEIGHTS = [1.25, 0.9, 0.68, 0.9, 1.25];

export function drawBackdrop(ctx: Ctx, W: number, H: number, scene: number, t: number, loud: number) {
  const look = LOOKS[scene % LOOKS.length], u = Math.min(W, H) / 1080;
  ctx.fillStyle = look.back; ctx.fillRect(0, 0, W, H);
  const enter = 1 - (1 - Math.min(1, t / 0.35)) ** 3, sway = Math.sin(t * 1.7) * 10 * u;
  const w = 900 * u, open = (330 + 420 * Math.min(1, loud)) * u * enter, cx = W / 2 + sway * 0.6, cy = H * (H > W ? 0.64 : 0.62);
  // Eyes blink every few seconds and lift a little with the voice.
  const blink = t % 3.1 > 2.98 ? 0.12 : 1, ey = cy - open / 2 - (150 + 26 * loud) * u + sway * 0.4;
  for (const side of [-1, 1]) {
    ctx.fillStyle = look.mouth === "#D3002D" ? "#FFF7FA" : look.mouth;
    ctx.beginPath(); ctx.ellipse(cx + side * 180 * u, ey, 62 * u, 62 * u * blink, 0, 0, 7); ctx.fill();
    if (blink === 1) { ctx.fillStyle = look.mouth === "#D3002D" ? "#2E0713" : "#FFF7FA"; ctx.beginPath(); ctx.arc(cx + side * 180 * u + (18 + sway) * u, ey - 16 * u, 20 * u, 0, 7); ctx.fill(); }
  }
  ctx.save();
  round(ctx, cx - w / 2, cy - open / 2, w, open, Math.min(190 * u, open / 2)); ctx.fillStyle = look.mouth; ctx.fill(); ctx.clip();
  const gap = 18 * u, tw = (w - gap * 6) / 5;
  HEIGHTS.forEach((h, i) => {
    const x = cx - w / 2 + gap + i * (tw + gap), th = Math.min(open * 0.36, 120 * u) * h;
    ctx.fillStyle = look.tooth;
    round(ctx, x, cy - open / 2 - 40 * u, tw, th + 40 * u, 34 * u); ctx.fill();
    round(ctx, x, cy + open / 2 - th, tw, th + 40 * u, 34 * u); ctx.fill();
  });
  ctx.restore();
}
