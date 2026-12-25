import { msg } from "@/lib/msg";
/** Where the speech models are downloaded from. Set NEXT_PUBLIC_MODEL_HOST to serve your own copies. */
export const MODEL_HOST = process.env.NEXT_PUBLIC_MODEL_HOST ?? "https://huggingface.co/";

export async function loadRuntime(name: string) {
  const res = await fetch(`/ort/${name}.wasm.bin`);
  if (!res.ok || !res.body) throw new Error(msg("The AI runtime could not be downloaded. Check your connection and try again."));
  const wasm = await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  return { wasmBinary: wasm, wasmPaths: { mjs: new URL(`/ort/${name}.mjs`, self.location.origin).href } };
}

export const threads = () =>
  self.crossOriginIsolated ? Math.max(1, Math.min(8, Math.ceil((navigator.hardwareConcurrency || 2) * 0.75))) : 1;
