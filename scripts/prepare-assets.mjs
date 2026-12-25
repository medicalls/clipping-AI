// Cloudflare caps a static file at 25 MiB and one runtime is larger, so runtimes ship gzipped
// and the browser unpacks them (see lib/engine/runtime.ts).
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, existsSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";

const from = "node_modules/onnxruntime-web/dist/";
mkdirSync("public/ort", { recursive: true });
for (const name of ["ort-wasm-simd-threaded.asyncify", "ort-wasm-simd-threaded"]) {
  copyFileSync(`${from}${name}.mjs`, `public/ort/${name}.mjs`);
  const target = `public/ort/${name}.wasm.bin`;
  if (existsSync(target) && statSync(target).mtimeMs > statSync(`${from}${name}.wasm`).mtimeMs) continue;
  writeFileSync(target, gzipSync(readFileSync(`${from}${name}.wasm`), { level: 9 }));
}
