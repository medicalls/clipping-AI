import { round, type Ctx } from "./draw";

type Picture = CanvasImageSource & { width: number; height: number };
const SETS = [["#FF9ECF", "#FFE3F1"], ["#FFE14A", "#FFF7FA"], ["#D3002D", "#FF9ECF"], ["#2E0713", "#D3002D"]];

/** A small photo set: colored wall, disc behind the product, soft shadow, slow turn. */
export function drawStudio(ctx: Ctx, W: number, H: number, scene: number, age: number, span: number, product: Picture, accent: string) {
  const u = Math.min(W, H) / 1080, [wall, disc] = scene % SETS.length === 1 ? [accent, "#FFF7FA"] : SETS[scene % SETS.length], tall = H > W;
  const pop = scene && age < 0.4 ? 1 + 1.7 * (age / 0.4 - 1) ** 3 + 0.7 * (age / 0.4 - 1) ** 2 : 1; // lands with a small overshoot; the first one is there from the first frame, which is also the cover
  const cx = W / 2, cy = H * (tall ? 0.44 : 0.46), r = (tall ? 430 : 400) * u;
  ctx.fillStyle = wall; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(cx, cy);
  if (scene % 3 === 0) { // rays
    ctx.save(); ctx.rotate(age * 0.12); ctx.fillStyle = disc; ctx.globalAlpha = 0.45;
    for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-150 * u, -2200 * u); ctx.lineTo(150 * u, -2200 * u); ctx.fill(); }
    ctx.restore();
  }
  ctx.fillStyle = disc; ctx.beginPath();
  if (scene % 3 === 2) ctx.roundRect(-r * pop, -r * 1.15 * pop, r * 2 * pop, r * 2.3 * pop, 120 * u); else ctx.arc(0, 0, r * pop, 0, 7);
  ctx.fill();
  const box = r * 1.72, k = Math.min(box / product.width, (box * 1.15) / product.height) * pop * (1 + 0.06 * (age / span)), w = product.width * k, h = product.height * k, bob = Math.sin(age * 2.1) * 12 * u;
  ctx.fillStyle = "rgba(46,7,19,.22)"; ctx.beginPath(); ctx.ellipse(0, h / 2 + 26 * u, Math.max(1, w * 0.4 - bob), 22 * u, 0, 0, 7); ctx.fill();
  ctx.translate(0, bob - 8 * u); ctx.rotate(Math.sin(age * 1.3 + scene) * 0.045);
  ctx.drawImage(product, -w / 2, -h / 2, w, h);
  ctx.restore();
}

/** A price or offer, slapped on like a label. */
export function drawSticker(ctx: Ctx, W: number, H: number, age: number, text: string, accent: string) {
  if (age < 0.35) return;
  const u = Math.min(W, H) / 1080, k = Math.min(1, (age - 0.35) / 0.14), size = 76 * u;
  ctx.save();
  ctx.font = `400 ${size}px "Bagel Fat One","Bagel Fat One Ext","Baloo Bhaijaan 2","Onest",sans-serif`;
  const w = Math.min(W * 0.8, ctx.measureText(text).width) + size, h = size * 1.7;
  ctx.translate(W * 0.93 - w / 2, H * (H > W ? 0.2 : 0.2)); ctx.rotate(0.07); ctx.scale(1.5 - 0.5 * k, 1.5 - 0.5 * k); ctx.globalAlpha = k;
  ctx.fillStyle = "#D3002D"; round(ctx, -w / 2, -h / 2, w, h, 26 * u); ctx.fill();
  ctx.strokeStyle = "#FFF7FA"; ctx.lineWidth = 8 * u; ctx.stroke();
  ctx.fillStyle = accent === "#D3002D" ? "#FFF7FA" : "#FFF7FA"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.direction = /[\u0590-\u08ff]/.test(text) ? "rtl" : "ltr";
  ctx.fillText(text, 0, size * 0.36, W * 0.8);
  ctx.restore();
}
