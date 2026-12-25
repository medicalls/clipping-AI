"use client";
import { msg } from "@/lib/msg";
import { Link, useLang, useT } from "@/lib/i18n";
import { Hero, LiveDemo } from "@/components/landing";
import { OnTime, Shops, Tongues } from "@/components/more";
import { Pricing } from "@/components/pricing";
import { Footer, Header } from "@/components/shell";
import { BRAND, PLANS, YOUTUBE } from "@/lib/plans";

const FAQ = [
  [msg("What happens to my video?"), msg("It never leaves your device. The listening, framing, dubbing and exporting all run inside your browser. Only text is sent to our server: the moments it found, so a language model can rank them, and the lines you ask to translate. That text isn't stored.")],
  [msg("Which videos work?"), msg("MP4, MOV, WebM and MKV files where someone talks. Use your own recordings, or ones you have permission to cut. We don't download from YouTube or TikTok links, because those sites don't allow it.")],
  [msg("Does the dubbing copy my voice?"), msg("Not yet. You pick one of ten voices, and each of them speaks all 31 languages. The voice is made by software, so label it when you post.")],
  [msg("Can it post for me?"), YOUTUBE ? msg("On YouTube, yes: connect your channel and Loudcut schedules the videos. TikTok and Instagram only open that to approved apps, and we aren't approved yet, so there you download the video and post it yourself.") : msg("Not yet. YouTube, TikTok and Instagram only open that to apps they have approved, and we aren't there yet. Your videos come out finished, with a title and a text, and you post them yourself.")],
  [msg("How long does it take?"), msg("It depends on your computer. The first visit downloads the speech reader, 80 to 200 MB, and the first dub downloads the voices, about 100 MB. Both are kept for next time. A computer with a recent graphics chip is much faster than an old laptop.")],
  [msg("Does it work on a phone?"), msg("Yes, for shorter videos in a recent Chrome or Safari. For an hour-long podcast, use a computer.")],
  [msg("Will my clips go viral?"), msg("Nobody can promise that. Loudcut shows you the strongest moments and says why it chose each one. You decide what to post.")],
  [msg("Can I cancel?"), msg("Any time, from your account page. You keep your plan until the period ends. Before a yearly plan renews, we email you a week ahead.")],
];

export default function Home() {
  const t = useT(), lang = useLang();
  return (
    <>
      <Header tone="gum" />
      <main>
        <Hero />
        <LiveDemo />
        <Tongues />
        <section className="mx-auto grid max-w-7xl gap-x-16 gap-y-14 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <h2 className="display text-4xl sm:text-6xl">{t("It tells you why")}</h2>
            <p className="mt-5 max-w-xl text-lg leading-relaxed">{t("A score on its own leaves you guessing. Loudcut also says what it heard: a confession, a number, a question that gets answered. If you're after something else, tell it, and it looks again.")}</p>
            <h2 className="display mt-16 text-4xl sm:text-6xl">{t("It knows what day it is")}</h2>
            <p className="mt-5 max-w-xl text-lg leading-relaxed">{t("You may have talked about today's big topic months ago. Loudcut reads what people are talking about now and points at the moments in your video that match.")}</p>
            <Link href="/studio/topic" className="btn btn-line mt-7">{t("Or make a video from a topic")}</Link>
          </div>
          <figure className="mx-auto w-full max-w-sm">
            <video src={`/demo/one-hour-${lang}.mp4`} poster={`/demo/one-hour-${lang}.jpg`} controls playsInline preload="none" className="aspect-[9/16] w-full rounded-frame bg-cola" />
          </figure>
        </section>
        <section className="bg-gum-soft">
          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28">
            <h2 className="display max-w-4xl text-4xl sm:text-6xl">{t("Your video never leaves your computer")}</h2>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed">{t("There's no upload bar, because there's no upload. Your own computer finds the clips, reads the new voice and makes the file, which is also why we don't sell credits by the minute.")}</p>
          </div>
        </section>
        <Shops />
        <OnTime />
        <Pricing />
        <section className="mx-auto max-w-4xl px-4 pb-24 sm:px-6">
          <h2 className="display text-4xl sm:text-6xl">{t("Questions")}</h2>
          <div className="mt-8 divide-y-2 divide-line border-y-2 border-line">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group py-5">
                <summary className="flex list-none items-center justify-between gap-4 text-xl font-semibold [&::-webkit-details-marker]:hidden">{t(q)}<svg viewBox="0 0 20 20" className="size-5 shrink-0 transition-transform group-open:rotate-45" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden><path d="M10 3v14M3 10h14" /></svg></summary>
                <p className="mt-3 max-w-[65ch] text-lg leading-relaxed">{t(a)}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <Footer />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([
        { "@context": "https://schema.org", "@type": "SoftwareApplication", name: BRAND.name, applicationCategory: "MultimediaApplication", operatingSystem: "Web", offers: Object.values(PLANS).map((p) => ({ "@type": "Offer", name: p.name, price: p.month, priceCurrency: "USD" })) },
        { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: t(q), acceptedAnswer: { "@type": "Answer", text: t(a) } })) },
      ]) }} />
    </>
  );
}
