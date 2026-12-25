// Background music made from scratch, so nobody has to clear a licence.
export type Music = "none" | "bounce" | "calm" | "drive";
const TUNES: Record<Exclude<Music, "none">, { bpm: number; chords: number[][]; kick: number[]; snare: number[]; hat: number[]; bass: number[]; pluck: number[]; cut: number }> = {
  bounce: { bpm: 112, chords: [[60, 64, 67, 71], [57, 60, 64, 67], [62, 65, 69, 72], [55, 59, 62, 65]], kick: [0, 6, 8, 14], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], bass: [0, 3, 6, 8, 11, 14], pluck: [2, 5, 10, 13], cut: 0.35 },
  calm: { bpm: 78, chords: [[57, 60, 64, 71], [53, 57, 60, 64], [60, 64, 67, 71], [55, 59, 62, 69]], kick: [0, 10], snare: [4, 12], hat: [2, 6, 10, 14], bass: [0, 8], pluck: [0, 3, 6, 9, 12], cut: 0.18 },
  drive: { bpm: 126, chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]], kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14, 15], bass: [2, 3, 6, 7, 10, 11, 14], pluck: [0, 3, 6, 8, 11, 14], cut: 0.45 },
};
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

/** Adds the tune under a voice, dipping while someone speaks. */
export function addMusic(voice: Float32Array, rate: number, kind: Music, gain = 0.5) {
  if (kind === "none") return;
  const m = TUNES[kind], step = 60 / m.bpm / 4, bar = Math.round(step * 16 * rate), loop = new Float32Array(bar * 4);
  const put = (at: number, seconds: number, f: (t: number) => number) => { const k = Math.round(at * rate), n = Math.round(seconds * rate); for (let i = 0; i < n; i++) loop[(k + i) % loop.length] += f(i / rate); };
  let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) / 1073741823 - 1);
  m.chords.forEach((chord, b) => {
    const t0 = b * step * 16;
    for (const k of m.kick) put(t0 + k * step, 0.22, (t) => 0.75 * Math.sin(6.283 * (48 * t + 9 * (1 - Math.exp(-t * 34)))) * Math.exp(-t * 14));
    for (const k of m.snare) put(t0 + k * step, 0.18, (t) => (0.3 * rand() + 0.16 * Math.sin(6.283 * 190 * t)) * Math.exp(-t * 26));
    for (const k of m.hat) { let last = 0; put(t0 + k * step, 0.05, (t) => { const r = rand(), v = r - last; last = r; return 0.07 * v * Math.exp(-t * 85); }); }
    for (const k of m.bass) put(t0 + k * step, step * 1.8, (t) => { const f = hz(chord[0] - 24); return 0.34 * (Math.sin(6.283 * f * t) + 0.3 * Math.sin(12.566 * f * t)) * Math.exp(-t * 5) * Math.min(1, t * 200); });
    m.pluck.forEach((k, i) => { const f = hz(chord[i % chord.length] + 12); put(t0 + k * step, 0.5, (t) => 0.11 * (Math.sin(6.283 * f * t) + m.cut * Math.sin(12.566 * f * t) + m.cut * 0.4 * Math.sin(18.85 * f * t)) * Math.exp(-t * 9) * Math.min(1, t * 300)); });
    for (const n of chord) put(t0, step * 16, (t) => 0.035 * Math.sin(6.283 * hz(n) * t + 0.4 * Math.sin(t * 5)) * Math.min(1, t * 4) * Math.min(1, Math.max(0, step * 16 - t) * 6));
  });
  let env = 0;
  const end = voice.length / rate;
  for (let i = 0; i < voice.length; i++) {
    const v = Math.abs(voice[i]); env = v > env ? env + (v - env) * 0.004 : env * 0.99994;
    const t = i / rate, fade = Math.min(1, t * 3, Math.max(0, end - t) * 1.6);
    voice[i] = Math.max(-0.98, Math.min(0.98, voice[i] + loop[i % loop.length] * gain * (0.5 - Math.min(0.3, env * 1.6)) * fade));
  }
}
