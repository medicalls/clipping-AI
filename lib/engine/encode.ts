import { msg } from "@/lib/msg";
import { AudioSample, AudioSampleSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeAudio, getFirstEncodableVideoCodec } from "mediabunny";
import { registerAacEncoder } from "@mediabunny/aac-encoder";

export const FPS = 30;

export async function openOutput(canvas: OffscreenCanvas, audio: { rate: number; channels: number } | null) {
  const { width, height } = canvas;
  const bitrate = Math.round(width * height * 4.2);
  const codec = await getFirstEncodableVideoCodec(["avc", "hevc", "av1", "vp9"], { width, height, bitrate });
  if (!codec) throw new Error(msg("This browser can't create video files. Open Loudcut in a current version of Chrome, Edge or Safari."));
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
  const video = new CanvasSource(canvas, { codec, bitrate, keyFrameInterval: 2 });
  output.addVideoTrack(video, { frameRate: FPS });
  let sound: AudioSampleSource | null = null;
  if (audio) {
    if (!(await canEncodeAudio("aac", { numberOfChannels: audio.channels, sampleRate: audio.rate }))) {
      try { registerAacEncoder(); } catch { /* already registered */ }
    }
    sound = new AudioSampleSource({ codec: "aac", bitrate: 160_000 });
    output.addAudioTrack(sound);
  }
  await output.start();
  return {
    video,
    async addAudio(planes: Float32Array[], rate: number, from: number) {
      const n = planes[0].length;
      const data = new Float32Array(n * planes.length);
      planes.forEach((p, c) => data.set(p, c * n));
      const sample = new AudioSample({ data, format: "f32-planar", numberOfChannels: planes.length, sampleRate: rate, timestamp: from });
      await sound!.add(sample);
      sample.close();
    },
    cancel: () => output.cancel(),
    async finish() {
      video.close();
      sound?.close();
      await output.finalize();
      return new Blob([(output.target as BufferTarget).buffer!], { type: "video/mp4" });
    },
  };
}

/** Brings speech to a steady level and keeps peaks under clipping. */
export function level(planes: Float32Array[], target = 0.11) {
  let sum = 0, n = 0, peak = 0;
  for (const p of planes) for (const v of p) { const a = Math.abs(v); peak = Math.max(peak, a); if (a > 0.01) { sum += v * v; n++; } }
  const gain = Math.min(6, target / Math.max(1e-4, Math.sqrt(sum / Math.max(1, n))));
  for (const p of planes) for (let i = 0; i < p.length; i++) { const v = p[i] * gain; p[i] = Math.abs(v) > 0.8 ? Math.sign(v) * (0.8 + 0.18 * Math.tanh((Math.abs(v) - 0.8) / 0.18)) : v; }
}
