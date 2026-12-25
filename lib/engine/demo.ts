import { msg } from "@/lib/msg";
import type { Transcript } from "./types";
import type { Plan, Shot } from "./reframe";

export type Demo = { transcript: Transcript; plan: Plan; file: File };

/** The sample podcast ships with its transcript and camera plan, so visitors see results at once. */
export async function loadDemo(): Promise<Demo> {
  const [res, video] = await Promise.all([fetch("/demo/podcast.json"), fetch("/demo/podcast.mp4")]);
  if (!res.ok || !video.ok) throw new Error(msg("The sample didn't load. Check your connection and try again."));
  const { speakers, ...transcript } = (await res.json()) as Transcript & { speakers: [number, number, number][] };
  const path: Shot[] = [];
  let who = -1;
  for (const [person, s, e] of speakers) {
    if (e - s < 1.2 && who >= 0) continue; // don't cut away for a one-word reply
    path.push({ t: Math.max(0, s - 0.1), x: person ? 0.708 : 0.292, y: 0.5, h: 0.4, cut: who >= 0 && who !== person });
    who = person;
  }
  return { transcript, plan: { layout: "follow", people: [path] }, file: new File([await video.blob()], "Soap podcast (sample).mp4", { type: "video/mp4" }) };
}
