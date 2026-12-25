"use client";
import { msg } from "@/lib/msg";
import { api } from "./api";

/** Sends a finished video from this browser straight to YouTube. With `at`, YouTube publishes it then, even if this computer is off. */
export async function upload(channel: string, o: { blob: Blob; title: string; post: string; at?: number; lang: string; synthetic: boolean }, on: (ratio: number) => void): Promise<string> {
  const { token } = await api<{ token: string }>("/youtube/token", { channel });
  const tags = (o.post.match(/#[\p{L}\p{N}_]+/gu) ?? []).map((t) => t.slice(1)).slice(0, 12);
  const later = !!o.at && o.at > Date.now() + 60_000;
  const res = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "x-upload-content-type": "video/mp4", "x-upload-content-length": String(o.blob.size) },
    body: JSON.stringify({
      snippet: { title: o.title.replace(/[<>]/g, "").slice(0, 100) || msg("Video"), description: o.post.replace(/[<>]/g, "").slice(0, 4900), tags, categoryId: "22", defaultLanguage: o.lang },
      status: { privacyStatus: later ? "private" : "public", ...(later && { publishAt: new Date(o.at!).toISOString() }), selfDeclaredMadeForKids: false, containsSyntheticMedia: o.synthetic },
    }),
  }).catch(() => { throw new Error(msg("YouTube couldn’t be reached. Check your connection and try again.")); });
  if (!res.ok) throw new Error(why(res.status, await res.text()));
  const url = res.headers.get("location")!;
  return new Promise((ok, no) => { // XHR, because fetch can't report how much was sent
    const x = new XMLHttpRequest();
    x.open("PUT", url); x.setRequestHeader("content-type", "video/mp4");
    x.upload.onprogress = (e) => { if (e.lengthComputable) on(e.loaded / e.total); };
    x.onload = () => (x.status < 300 ? ok(`https://www.youtube.com/watch?v=${JSON.parse(x.responseText).id}`) : no(new Error(why(x.status, x.responseText))));
    x.onerror = () => no(new Error(msg("The upload to YouTube was cut off. Try again.")));
    x.send(o.blob);
  });
}
const why = (status: number, text: string) =>
  /uploadLimitExceeded/.test(text) ? msg("YouTube’s daily upload limit for this channel is reached. Try again tomorrow.") : /quota|rateLimit/i.test(text) ? msg("Loudcut has used today’s YouTube uploads. Try again tomorrow, or download the video and post it yourself.")
    : status === 401 || status === 403 ? msg("YouTube refused the upload. Connect your channel again.") : msg("YouTube refused this video. Download it and try posting it yourself.");

/** Opens Google's page in a small window and waits up to three minutes for the channel to appear. The window can't be watched: isolation hides it from this page. */
export async function connect(look: () => Promise<boolean>) {
  window.open("/api/youtube/connect", "_blank", "width=520,height=720");
  for (let i = 0; i < 90; i++) { await new Promise((r) => setTimeout(r, 2000)); if (await look().catch(() => false)) return true; }
  return false;
}
