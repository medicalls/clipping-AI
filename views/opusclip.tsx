"use client";
import { msg } from "@/lib/msg";
import { Link, T, useT } from "@/lib/i18n";
import { Text } from "@/components/page";
import { PLANS, YOUTUBE } from "@/lib/plans";
const { free, creator, pro } = PLANS;
const ROWS = [
  [msg("You pay for"), msg("Clips you export"), msg("Minutes of video you load: 1 credit a minute")],
  [msg("Free plan"), msg("{n} exports a month, watermark", { n: free.exports }), msg("60 credits a month, watermark, clips exportable for 3 days")],
  [msg("Paid, by the month"), msg("${a} or ${b}", { a: creator.month, b: pro.month }), msg("${a} or ${b}", { a: 15, b: 29 })],
  [msg("Paid, by the year"), msg("${a} or ${b}", { a: creator.year, b: pro.year }), msg("$174 for Pro")],
  [msg("What that covers"), msg("{a} or {b} exports a month", { a: creator.exports, b: pro.exports }), msg("150 credits a month on Starter, 3,600 over the year on Pro")],
  [msg("Where your video goes"), msg("Stays on your device"), msg("Uploaded to their servers")],
  [msg("Dubbing"), msg("31 languages, from Creator"), msg("Yes, on Pro")],
  [msg("Posts to your accounts for you"), YOUTUBE ? msg("YouTube. For the others you download and post") : msg("Not yet, you download and post"), msg("Yes")],
  [msg("Scheduler"), YOUTUBE ? msg("YouTube, from Creator") : msg("Gives each video a date, you post it"), msg("Yes, on Pro")],
  [msg("Team seats"), msg("No"), msg("2 on Pro")],
];
export default function View() {
  const t = useT();
  return (
  <Text title={t("Loudcut or OpusClip?")}>
    <p><T k="We make Loudcut, so read this knowing that. OpusClip’s side comes from <a>its pricing page</a> and <aa>its help page on credits</aa>, checked on December 25, 2026. Prices change, so look there before you decide." a={(x: React.ReactNode) => <a href="https://www.opus.pro/pricing" rel="nofollow">{x}</a>} aa={(x: React.ReactNode) => <a href="https://help.opus.pro/docs/article/how-are-credits-consumed" rel="nofollow">{x}</a>} /></p>
    <div className="thin-scroll my-8 overflow-x-auto">
      <table className="w-full min-w-[560px] text-start"><thead><tr className="border-b-2 border-cola [&_th]:py-3 [&_th]:pe-4"><th></th><th>Loudcut</th><th>OpusClip</th></tr></thead>
        <tbody>{ROWS.map(([a, b, c]) => <tr key={a} className="border-b border-line align-top [&>*]:py-3 [&>*]:pe-4"><th scope="row" className="w-1/4 font-semibold">{t(a)}</th><td>{t(b)}</td><td>{t(c)}</td></tr>)}</tbody></table>
    </div>
    <h2>{t("Pick OpusClip if")}</h2>
    <ul><li>{t("you want clips posted to TikTok or Instagram for you,")}</li><li>{t("you work on a phone or an old laptop and want someone else’s servers to do the heavy work,")}</li><li>{t("you work in a team that shares one workspace.")}</li></ul>
    <h2>{t("Pick Loudcut if")}</h2>
    <ul><li>{t("your recordings are long. A two-hour stream costs 120 credits on OpusClip whether you keep one clip or ten. Here, looking is free and you only count what you export,")}</li><li>{t("your footage is private, or you’d rather not upload 10 GB,")}</li><li>{t("you want to know why a moment was chosen and to steer the search in your own words.")}</li></ul>
    <h2>{t("Try both on the same video")}</h2>
    <p>{t("Both have a free plan. Load the same recording in each and keep the one whose clips you’d post.")}</p>
    <p><Link href="/studio" className="btn btn-main !text-milk !no-underline">{t("Open the studio")}</Link></p>
  </Text>
);
}
