import type { Metadata } from "next";
import Link from "next/link";
import { Text } from "@/components/page";
import { PLANS } from "@/lib/plans";
export const metadata: Metadata = { title: "Loudcut compared with OpusClip", description: "Prices, limits and what each one does better, checked against OpusClip's own pages in December 2026.", alternates: { canonical: "/compare/opusclip" } };
const { free, creator, pro } = PLANS;
const ROWS = [
  ["You pay for", "Clips you export", "Minutes of video you load: 1 credit a minute"],
  ["Free plan", `${free.exports} exports a month, watermark`, "60 credits a month, watermark, clips exportable for 3 days"],
  ["Paid, by the month", `$${creator.month} or $${pro.month}`, "$15 or $29"],
  ["Paid, by the year", `$${creator.year} or $${pro.year}`, "$174 for Pro"],
  ["What that covers", `${creator.exports} or ${pro.exports.toLocaleString("en-US")} exports a month`, "150 credits a month on Starter, 3,600 over the year on Pro"],
  ["Where your video goes", "Stays on your device", "Uploaded to their servers"],
  ["Posts to your accounts for you", "No, you download and post", "Yes"],
  ["Scheduler", "No", "Yes, on Pro"],
  ["Dubbing and added footage", "No", "Yes, on Pro"],
  ["Team seats", "No", "2 on Pro"],
];
export default () => (
  <Text title="Loudcut or OpusClip?">
    <p>We make Loudcut, so read this knowing that. OpusClip’s side comes from <a href="https://www.opus.pro/pricing" rel="nofollow">its pricing page</a> and <a href="https://help.opus.pro/docs/article/how-are-credits-consumed" rel="nofollow">its help page on credits</a>, checked on December 25, 2026. Prices change, so look there before you decide.</p>
    <div className="thin-scroll my-8 overflow-x-auto">
      <table className="w-full min-w-[560px] text-left"><thead><tr className="border-b-2 border-cola [&_th]:py-3 [&_th]:pr-4"><th></th><th>Loudcut</th><th>OpusClip</th></tr></thead>
        <tbody>{ROWS.map(([a, b, c]) => <tr key={a} className="border-b border-line align-top [&>*]:py-3 [&>*]:pr-4"><th scope="row" className="w-1/4 font-semibold">{a}</th><td>{b}</td><td>{c}</td></tr>)}</tbody></table>
    </div>
    <h2>Pick OpusClip if</h2>
    <ul><li>you want clips posted and scheduled for you,</li><li>you work on a phone or an old laptop and want someone else’s servers to do the heavy work,</li><li>you need dubbing, added footage or a team workspace.</li></ul>
    <h2>Pick Loudcut if</h2>
    <ul><li>your recordings are long. A two-hour stream costs 120 credits on OpusClip whether you keep one clip or ten. Here, looking is free and you only count what you export,</li><li>your footage is private, or you’d rather not upload 10 GB,</li><li>you want to know why a moment was chosen and to steer the search in your own words.</li></ul>
    <h2>Try both on the same video</h2>
    <p>Both have a free plan. Load the same recording in each and keep the one whose clips you’d post.</p>
    <p><Link href="/studio" className="btn btn-main !text-milk !no-underline">Open the studio</Link></p>
  </Text>
);
