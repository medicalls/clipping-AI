import { describe, expect, it } from "vitest";
import { findMoments, isFiller, keepRanges } from "../lib/engine/moments";
import { plan, shotAt } from "../lib/engine/reframe";
import { fit, lengthOf, linesOf, spansOf, toOut, toSource } from "../lib/engine/timeline";
import type { Clip, Transcript, Word } from "../lib/engine/types";
import { spokenText, timing, VOICE_RATE } from "../lib/engine/voice";
import { hourIn, nextSlot } from "../lib/slots";
import { textOf, json } from "../worker/ai";
import { safePath } from "../worker/auth";
import { verify } from "../worker/polar";
import { readBluesky, readWikipedia } from "../worker/trends";

const words = (text: string, from = 0, step = 0.35): Word[] => text.split(" ").map((t, i) => ({ t, s: from + i * step, e: from + i * step + 0.3 }));
const talk = (parts: string[]): Transcript => { const all: Word[] = []; for (const p of parts) all.push(...words(p, (all.at(-1)?.e ?? 0) + 0.5)); return { lang: "en", duration: all.at(-1)!.e + 1, words: all, loudness: [] }; };

describe("moments", () => {
  const dull = "And then we went to the shop and we looked at the shelves and it was a normal day for everyone there. ".trim();
  const t = talk([...Array(12).fill(dull), "Nobody tells you this, but I lost $11,000 in my first year. I was terrified to tell anyone. That was the biggest mistake I ever made. So here is what I learned from it.", ...Array(12).fill(dull)]);
  it("puts the confession first", () => { const [best] = findMoments(t); expect(best.text).toContain("$11,000"); expect(best.reasons.length).toBeGreaterThan(0); });
  it("follows what the person asks for", () => expect(findMoments(t, { steer: "terrified to tell" })[0].text).toContain("terrified"));
  it("offers a very short video whole", () => expect(findMoments(talk(["Hi there."]))).toHaveLength(1));
  it("cuts pauses and ums, and maps time both ways", () => {
    const w: Word[] = [{ t: "So", s: 0, e: 0.3 }, { t: "um,", s: 0.4, e: 0.7 }, { t: "yes.", s: 0.8, e: 1.1 }, { t: "Right.", s: 4, e: 4.4 }];
    const clip = { start: 0, end: 5, tighten: true } as Clip, r = spansOf(clip, w); expect(isFiller("um,")).toBe(true); expect(lengthOf(r)).toBeLessThan(3); expect(lengthOf(spansOf({ ...clip, tighten: false }, w))).toBeCloseTo(5);
    expect(toOut(r, toSource(r, 0.9))).toBeCloseTo(0.9); expect(keepRanges(w, 0, 5, true).length).toBeGreaterThan(1);
  });
});

describe("framing", () => {
  const face = (x: number) => ({ x, y: 0.4, w: 0.1, h: 0.2, score: 0.9 });
  const samples = (xs: number[]) => Array.from({ length: 20 }, (_, i) => ({ t: i / 2, faces: xs.map(face), cut: false }));
  it("follows one person", () => { const p = plan(samples([0.7]), "auto"); expect(p.layout).toBe("follow"); expect(shotAt(p.people[0], 3).x).toBeCloseTo(0.75, 1); });
  it("stacks two people", () => expect(plan(samples([0.25, 0.75]), "auto").layout).toBe("split"));
  it("shows everything when nobody is there", () => expect(plan(samples([]), "auto").layout).toBe("fit"));
});

describe("speaking", () => {
  it("cleans what the voice would stumble on", () => { expect(spokenText("Salt & soap 🧼 … yes", "en")).toBe("Salt and soap. yes."); expect(spokenText("هل هذا صحيح؟", "ar")).toMatch(/؟$/); });
  it("spreads words over the sound in order", () => {
    const audio = new Float32Array(VOICE_RATE * 3).fill(0.2); audio.fill(0, VOICE_RATE * 1.4, VOICE_RATE * 1.7);
    const w = timing("One two, three four.", audio); expect(w.map((x) => x.t)).toEqual(["One", "two,", "three", "four."]);
    expect(w[1].e).toBeLessThanOrEqual(1.45); expect(w[2].s).toBeGreaterThanOrEqual(1.65); expect(w[3].e).toBeLessThanOrEqual(3);
  });
});

describe("dubbing", () => {
  const w = [...words("Soap was once worth gold.", 0.5), ...words("Kings hid it in chests.", 4)], clip = { start: 0, end: 7, tighten: false } as Clip, lines = linesOf(w, clip);
  const voice = (seconds: number) => ({ audio: new Float32Array(Math.round(seconds * VOICE_RATE)).fill(0.5), seconds, words: [{ t: "x", s: 0, e: seconds }] });
  it("splits the speech into its sentences", () => expect(lines.map((l) => l.from)).toEqual(["Soap was once worth gold.", "Kings hid it in chests."]));
  it("starts every new line on its own picture, even when it runs longer", () => {
    const made = fit(clip, w, lines, [voice(6), voice(1)]);
    expect(made.words[1].s).toBeCloseTo(toOut(made.spans, 4), 0); expect(made.words[0].e).toBeLessThanOrEqual(made.words[1].s);
    expect(made.audio.length / VOICE_RATE).toBeCloseTo(lengthOf(made.spans), 2); expect(made.spans.every((s, i) => !i || s.o0 === made.spans[i - 1].o1)).toBe(true);
  });
});

describe("posting times", () => {
  const c = { every: 6, from: 9, to: 21, zone: "Asia/Dubai", start: 0 }, now = Date.UTC(2026, 0, 5, 10);
  it("stays inside the chosen hours and keeps its distance", () => { let last: number | undefined; for (let i = 0; i < 20; i++) { const at = nextSlot(c, last, now); if (last) expect(at - last).toBeGreaterThanOrEqual(6 * 3_600_000); expect(hourIn(c.zone, at)).toBeGreaterThanOrEqual(9); expect(hourIn(c.zone, at)).toBeLessThanOrEqual(21); last = at; } });
  it("skips missed slots instead of posting a burst", () => expect(nextSlot(c, now - 40 * 86_400_000, now)).toBeGreaterThan(now));
});

describe("server helpers", () => {
  it("reads all three answer shapes", () => { expect(textOf({ response: "a" })).toBe("a"); expect(textOf({ choices: [{ message: { content: "b" } }] })).toBe("b"); expect(textOf({ output: [{ type: "reasoning" }, { type: "message", content: [{ text: "c" }] }] })).toBe("c"); });
  it("finds the JSON in a chatty answer", () => { expect(json('Sure: {"a":1} ok')).toEqual({ a: 1 }); expect(json("no")).toBeNull(); });
  it("only returns to pages on this site", () => { expect(safePath("/pricing?buy=creator-year")).toBe("/pricing?buy=creator-year"); for (const p of ["//evil.test", "https://evil.test", "/\\evil.test", undefined]) expect(safePath(p)).toBe("/studio"); });
  it("reads trends", () => {
    expect(readWikipedia({ items: [{ articles: [{ article: "Main_Page", views: 1 }, { article: "Solar_eclipse", views: 250_000 }] }] })).toHaveLength(1);
    expect(readBluesky({ trends: [{ displayName: "Eclipse", link: "/profile/x/feed/1", postCount: 1200 }] })[0].url).toBe("https://bsky.app/profile/x/feed/1");
  });
  it("checks signatures made with either kind of secret", async () => {
    const raw = "plain-secret", at = 1_700_000_000_000, key = await crypto.subtle.importKey("raw", new TextEncoder().encode(raw), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = Buffer.from(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("id1.1700000000.{}"))).toString("base64");
    const h = (s: string) => new Headers({ "webhook-id": "id1", "webhook-timestamp": "1700000000", "webhook-signature": s });
    await expect(verify("{}", h(`v1,${sig}`), raw, at)).resolves.toBe("id1");
    await expect(verify("{} ", h(`v1,${sig}`), raw, at)).rejects.toThrow();
    await expect(verify("{}", h("v1,"), raw, at)).rejects.toThrow();
  });
});
