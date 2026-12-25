import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { findMoments, isFiller, keepRanges, lengthOf, toElapsed, toSource } from "../lib/engine/moments";
import { lookUp, numberWords, pronounce, readDictionary, spoken } from "../lib/engine/pronounce";
import { plan, shotAt } from "../lib/engine/reframe";
import type { Transcript, Word } from "../lib/engine/types";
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
    const r = keepRanges(w, 0, 5, true); expect(isFiller("um,")).toBe(true); expect(lengthOf(r)).toBeLessThan(3); expect(lengthOf(keepRanges(w, 0, 5, false))).toBeCloseTo(5);
    const s = toSource(r, 0.9); expect(toElapsed(r, s)).toBeCloseTo(0.9);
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
  const dict = readDictionary(gunzipSync(readFileSync("public/voice/en.bin")).toString());
  it.each([["$11,000", "eleven thousand dollars"], ["$1.5M", "one point five million dollars"], ["45%", "forty five percent"], ["1998", "nineteen ninety eight"], ["2005", "two thousand five"], ["21st", "twenty first"], ["3:30pm", "three thirty P M"], ["10x", "ten times"], ["$1.50", "one dollar fifty"], ["well-known", "well known"]])("says %s", (a, b) => expect(spoken(a)).toBe(b));
  it("counts", () => expect(numberWords(1_002_013)).toBe("one million two thousand thirteen"));
  it("changes the before a vowel and keeps the comma", () => expect(pronounce("The apple, the dog", dict).map((w) => w.sounds)).toEqual(["ði", "ˈæpᵊl,", "ðə", "dˈɔɡ."]));
  it("always finds something to say", () => { for (const w of ["Zyntriva", "loudcut", "FBI", "ChatGPT", "xqz"]) expect(lookUp(w, dict).length).toBeGreaterThan(1); });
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
