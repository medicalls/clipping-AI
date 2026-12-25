import { ALL_FORMATS, AudioSampleSink, BlobSource, Input, type InputAudioTrack } from "mediabunny";

export const open = (file: Blob) => new Input({ source: new BlobSource(file), formats: ALL_FORMATS });

/** Yields 16 kHz mono blocks. Averages every source sample that falls inside an output sample. */
export async function* mono16k(track: InputAudioTrack, end?: number) {
  const sink = new AudioSampleSink(track);
  let phase = 0, acc = 0, count = 0;
  for await (const sample of sink.samples(0, end)) {
    const { numberOfFrames: n, numberOfChannels: channels, sampleRate } = sample;
    const mix = new Float32Array(n);
    const plane = new Float32Array(n);
    for (let c = 0; c < channels; c++) {
      sample.copyTo(plane, { planeIndex: c, format: "f32-planar" });
      for (let i = 0; i < n; i++) mix[i] += plane[i] / channels;
    }
    sample.close();
    if (sampleRate < 16000) {
      const out = new Float32Array(Math.floor((n * 16000) / sampleRate));
      for (let i = 0; i < out.length; i++) out[i] = mix[Math.min(n - 1, Math.floor((i * sampleRate) / 16000))];
      yield out;
      continue;
    }
    const step = 16000 / sampleRate;
    const out = new Float32Array(Math.ceil(n * step) + 1);
    let o = 0;
    for (let i = 0; i < n; i++) {
      acc += mix[i];
      count++;
      phase += step;
      if (phase >= 1) {
        out[o++] = acc / count;
        phase -= 1;
        acc = 0;
        count = 0;
      }
    }
    yield out.subarray(0, o);
  }
}

export const rms = (a: Float32Array, from = 0, to = a.length) => {
  let sum = 0;
  for (let i = from; i < to; i++) sum += a[i] * a[i];
  return Math.sqrt(sum / Math.max(1, to - from));
};

/** Quietest 100 ms between two sample positions, so a chunk never ends mid-word. */
export function quietest(a: Float32Array, from: number, to: number) {
  let best = to, level = Infinity;
  for (let i = from; i + 1600 <= to; i += 800) {
    const v = rms(a, i, i + 1600);
    if (v < level) { level = v; best = i + 800; }
  }
  return best;
}
