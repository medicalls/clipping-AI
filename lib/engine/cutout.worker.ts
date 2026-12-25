import { msg } from "@/lib/msg";
import * as ort from "onnxruntime-web/wasm";
import { loadRuntime, threads } from "./runtime";

// U2-Net-p (Apache-2.0) finds the main thing in a picture. It runs here, so product photos stay on the device.
const SIZE = 320, MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
let session: Promise<ort.InferenceSession> | undefined;
const load = () => (session ??= (async () => {
  Object.assign(ort.env.wasm, await loadRuntime("ort-wasm-simd-threaded"));
  ort.env.wasm.numThreads = Math.min(4, threads());
  return ort.InferenceSession.create("/models/u2netp.onnx", { executionProviders: ["wasm"] });
})());

async function cut(file: Blob): Promise<{ cutout: Blob; share: number }> {
  const net = await load(), img = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(img.width, img.height));
  const W = Math.round(img.width * k), H = Math.round(img.height * k);
  const small = new OffscreenCanvas(SIZE, SIZE), s = small.getContext("2d", { willReadFrequently: true })!;
  s.fillStyle = "#fff"; s.fillRect(0, 0, SIZE, SIZE); s.drawImage(img, 0, 0, SIZE, SIZE);
  const { data } = s.getImageData(0, 0, SIZE, SIZE), x = new Float32Array(3 * SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) for (let c = 0; c < 3; c++) x[c * SIZE * SIZE + i] = (data[i * 4 + c] / 255 - MEAN[c]) / STD[c];
  const out = (await net.run({ [net.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, SIZE, SIZE]) }))[net.outputNames[0]].data as Float32Array;
  let lo = Infinity, hi = -Infinity; for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const mask = s.createImageData(SIZE, SIZE);
  let sum = 0, x0 = SIZE, x1 = 0, y0 = SIZE, y1 = 0;
  out.forEach((v, i) => {
    const a = Math.min(1, Math.max(0, ((v - lo) / Math.max(1e-6, hi - lo) - 0.12) / 0.7)); // pushes haze to nothing and the body to solid
    mask.data[i * 4 + 3] = a * 255; sum += a;
    if (a > 0.4) { const px = i % SIZE, py = Math.floor(i / SIZE); x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
  });
  s.putImageData(mask, 0, 0);
  if (x1 <= x0 || y1 <= y0) throw new Error(msg("There was no clear product in this photo. Try one with a plain background."));
  const pad = 6, fx = Math.max(0, x0 - pad) / SIZE, fy = Math.max(0, y0 - pad) / SIZE, fw = Math.min(SIZE, x1 + pad) / SIZE - fx, fh = Math.min(SIZE, y1 + pad) / SIZE - fy;
  const c = new OffscreenCanvas(Math.max(1, Math.round(W * fw)), Math.max(1, Math.round(H * fh))), ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, -W * fx, -H * fy, W, H);
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(small, -W * fx, -H * fy, W, H);
  img.close();
  return { cutout: await c.convertToBlob({ type: "image/png" }), share: sum / (SIZE * SIZE) };
}

self.onmessage = async (e: MessageEvent<{ id: string; file: Blob }>) => {
  try { self.postMessage({ id: e.data.id, ...(await cut(e.data.file)) }); }
  catch (err: any) { self.postMessage({ id: e.data.id, error: err?.message ?? String(err) }); }
};
