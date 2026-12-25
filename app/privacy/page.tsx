import type { Metadata } from "next";
import { Text } from "@/components/page";
import { BRAND } from "@/lib/plans";
export const metadata: Metadata = { title: "Privacy" };
export default () => (
  <Text title="Privacy" updated="December 25, 2026">
    <p>The short version: your videos stay on your device. We keep your email address, your plan and how many clips you exported. We don’t sell data and we don’t run ads or trackers.</p>
    <h2>What stays on your device</h2>
    <p>Your video, its sound, the full transcript, your edits and your finished clips. The studio saves projects in your browser’s own storage. Clearing the site’s data removes them.</p>
    <h2>What we receive</h2>
    <ul>
      <li><b>Short pieces of transcript.</b> To rank moments and suggest titles, the text of up to 14 excerpts goes to our server and through a language model run by Cloudflare. We don’t store it.</li>
      <li><b>Topics you type</b> when you make a video from a topic, handled the same way.</li>
      <li><b>Your account:</b> email address, name if Google shares it, what your channel is about, your brand kits, who invited you, and the site that first sent you here.</li>
      <li><b>Usage:</b> which clip you exported, as start and end times with part of the file’s name, so exporting it twice counts once.</li>
      <li><b>Payments:</b> your plan, its price and its dates. Polar handles the payment, so we never see your card.</li>
      <li><b>Counts without names:</b> how many visits, videos and exports happen each day.</li>
    </ul>
    <p>To stop abuse we count requests per internet address. We keep a scrambled form of the address for at most a day.</p>
    <h2>Who helps us run this</h2>
    <ul><li>Cloudflare hosts the site, the database and the language model.</li><li>Polar sells the plans, as the merchant on your receipt.</li><li>Resend delivers our emails.</li><li>Google, if you choose to sign in with it.</li><li>Hugging Face serves the speech model your browser downloads, and sees your internet address when it does.</li><li>Pexels supplies stock footage for topic videos. It passes through our server, so Pexels doesn’t see you.</li></ul>
    <h2>Cookies</h2>
    <p>One cookie keeps you signed in for up to 60 days. There are no others, which is why there’s no cookie banner.</p>
    <h2>Your choices</h2>
    <p>You can switch off tips and delete your account from the account page. Deleting removes your profile, usage and brand kits at once. We keep payment amounts without your name, because tax rules ask for them. For a copy of your data, or anything else, write to <a href={`mailto:${BRAND.contact}`}>{BRAND.contact}</a>.</p>
    <h2>Children</h2>
    <p>{BRAND.name} isn’t meant for anyone under 16.</p>
  </Text>
);
