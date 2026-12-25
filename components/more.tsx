"use client";
import { useRef, useState } from "react";
import { Link, useLang, useT } from "@/lib/i18n";
import { LANGS, type Lang } from "@/lib/msg";
import { YOUTUBE } from "@/lib/plans";

/** The sample clip, dubbed by Loudcut itself. */
export function Tongues() {
  const t = useT(), lang = useLang(), [now, setNow] = useState<Lang>(lang === "en" ? "fr" : lang), video = useRef<HTMLVideoElement>(null);
  return (
    <section className="bg-lemon">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[1.25fr_1fr] lg:gap-16">
        <div>
          <h2 className="display text-4xl sm:text-7xl">{t("Say it once, post it in 31 languages")}</h2>
          <p className="mt-6 max-w-xl text-lg leading-relaxed">{t("Loudcut translates what was said, reads it in a new voice and keeps it in time with the picture. The captions change language too. You can also keep the words and only change who says them.")}</p>
          <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label={t("Language of the sample")}>
            {LANGS.map(([id, name]) => <button key={id} aria-pressed={now === id} className={`btn min-h-14 px-6 text-lg ${now === id ? "bg-cola text-milk" : "border-2 border-cola/25 hover:border-cola"}`} onClick={() => { setNow(id); setTimeout(() => void video.current?.play().catch(() => {}), 60); }}>{name}</button>)}
          </div>
          <p className="mt-4 text-[15px]">{t("The same clip each time. The English one is the original.")}</p>
        </div>
        <video ref={video} key={now} src={`/demo/dub-${now}.mp4`} poster="/demo/dub.jpg" controls playsInline preload="none" className="mx-auto aspect-[9/16] w-full max-w-[330px] rounded-frame bg-cola object-cover" />
      </div>
    </section>
  );
}

export function Shops() {
  const t = useT(), lang = useLang();
  return (
    <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[1fr_1.25fr] lg:gap-16">
      <figure className="mx-auto w-full max-w-[330px] max-lg:order-2">
        <video src={`/demo/ad-${lang}.mp4`} poster={`/demo/ad-${lang}.jpg`} controls playsInline preload="none" className="aspect-[9/16] w-full rounded-frame bg-gum object-cover" />
        <figcaption className="mt-3 text-[15px] text-muted">{t("Made in Loudcut from one picture of a bar of soap we invented.")}</figcaption>
      </figure>
      <div>
        <h2 className="display text-4xl sm:text-7xl">{t("Got a photo? You’ve got an ad")}</h2>
        <p className="mt-6 max-w-xl text-lg leading-relaxed">{t("Add a photo of your product and what’s good about it. Loudcut cuts it out, writes several opening lines, reads the ad aloud and puts your price and your button on it.")}</p>
        <ul className="mt-6 max-w-xl list-disc space-y-2 ps-6 text-lg leading-snug marker:text-cherry">
          <li>{t("One version for each opening line, so you can test which one sells.")}</li>
          <li>{t("Already have a product video? Keep the speech, change the voice, the language, the framing and the look.")}</li>
          <li>{t("Your prices and claims go in as you wrote them. It doesn’t make up reviews.")}</li>
        </ul>
        <Link href="/studio/ad" className="btn btn-main mt-8 min-h-14 px-7 text-lg">{t("Make an ad")}</Link>
      </div>
    </section>
  );
}

export function OnTime() {
  const t = useT();
  return (
    <section className="bg-gum">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28">
        <h2 className="display max-w-5xl text-4xl sm:text-7xl">{t("Make a week of videos in one sitting")}</h2>
        <div className="mt-8 grid gap-x-16 gap-y-6 text-lg leading-relaxed lg:grid-cols-2">
          <p>{YOUTUBE ? t("Tell the autopilot what your channel is about, how long the videos are and how often to post: once a week, once a day, every 4 hours. It writes and makes them, you check them, and YouTube posts each one on time.") : t("Tell the autopilot what your channel is about, how long the videos are and how often you post: once a week, once a day, every 4 hours. It writes and makes them, each with the day and hour to post it.")}</p>
          <div><p>{YOUTUBE ? t("For TikTok and Instagram the videos come out finished and dated, and you post them from your phone.") : t("You check them and post them from your phone. YouTube will be able to publish them by itself once Google has approved Loudcut.")}</p><Link href="/studio/autopilot" className="btn mt-6 min-h-14 bg-cola px-7 text-lg text-milk hover:bg-cola-2">{t("Set up an autopilot")}</Link></div>
        </div>
      </div>
    </section>
  );
}
