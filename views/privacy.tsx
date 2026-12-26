"use client";
import { T, useT } from "@/lib/i18n";
import { Text } from "@/components/page";
import { BRAND, YOUTUBE } from "@/lib/plans";
export default function View() {
  const t = useT();
  return (
  <Text title={t("Privacy")} updated={Date.UTC(2026, 11, 26, 12)}>
    <p>{t("The short version: your videos stay on your device. We keep your email address, your plan and how many videos you exported. We don’t sell data and we don’t run ads or trackers.")}</p>
    <h2>{t("What stays on your device")}</h2>
    <p>{t("Your video, its sound, the full transcript, your edits and your finished clips. The studio saves projects in your browser’s own storage. Clearing the site’s data removes them.")}</p>
    <h2>{t("What we receive")}</h2>
    <ul>
      <li><T k="<b>Short pieces of transcript.</b> To rank moments and suggest titles, the text of up to 14 excerpts goes to our server and through a language model run by Cloudflare. We don’t store it." /></li>
      <li><T k="<b>Topics you type</b> when you make a video from a topic, handled the same way." /></li>
      <li><T k="<b>Your account:</b> email address, name if Google shares it, what your channel is about, your brand kits, who invited you, and the site that first sent you here." /></li>
      <li><T k="<b>Usage:</b> which clip you exported, as start and end times with part of the file’s name, so exporting it twice counts once." /></li>
      <li><T k="<b>Payments:</b> your plan, its price and its dates. Polar handles the payment, so we never see your card." /></li>
      <li><T k="<b>Counts without names:</b> how many visits, videos and exports happen each day." /></li>
      <li><T k="<b>Lines to translate</b> when you dub a clip, and what you write about a product when you ask for an ad. A language model run by Cloudflare reads them, and we don’t store them." /></li>
      <li><T k="<b>Product photos</b>, only when you ask for an AI picture. A small copy goes to a picture model run by Cloudflare and comes back as a new picture. We store neither." /></li>
      <li><T k="<b>Your autopilots:</b> the subject, the schedule and the scripts, so you can come back to them. Finished videos aren’t sent to us." /></li>
      {YOUTUBE && <li><T k="<b>Your YouTube channel,</b> if you connect it: its name, and a key that lets Loudcut upload videos you approve. We keep the key encrypted. Your browser sends the videos straight to YouTube." /></li>}
    </ul>
    <p>{t("To stop abuse we count requests per internet address. We keep a scrambled form of the address for at most a day.")}</p>
    <h2>{t("Signing in with Google")}</h2>
    <p>{t("When you sign in with Google, Google gives us your email address, your name and the address of your profile picture. We keep the email address and your first name, or your full name if Google gives no first name. We don’t keep the picture address, and we never see your password, contacts, mail or files.")}</p>
    <p><T k="We use them only to open your account, sign you in, greet you by name and write to you about Loudcut. We don’t sell them, use them for advertising, train AI with them or pass them on, except to the companies below that run the service. They are deleted when you delete your account. You can also cut the link in <a>your Google security settings</a>." a={(x: React.ReactNode) => <a href="https://myaccount.google.com/connections">{x}</a>} /></p>
    <h2>{t("Who helps us run this")}</h2>
    <ul><li>{t("Cloudflare hosts the site, the database, the language model and the picture model.")}</li><li>{t("Polar sells the plans, as the merchant on your receipt.")}</li><li>{t("Resend delivers our emails.")}</li><li>{t("Google, if you choose to sign in with it.")}</li><li>{t("Hugging Face serves the speech model your browser downloads, and sees your internet address when it does.")}</li><li>{t("Pexels supplies stock footage for topic videos. It passes through our server, so Pexels doesn’t see you.")}</li></ul>
    {YOUTUBE && <>
    <h2>{t("YouTube")}</h2>
    <p><T k="Loudcut uses YouTube API Services to upload and schedule your videos. We ask for permission to upload and to see your channel’s name, and use it for nothing else. Uploads follow the <a>YouTube Terms of Service</a>, and Google handles your data as its <aa>privacy policy</aa> says. You can disconnect a channel by deleting your account here, or at any time from <aaa>your Google security settings</aaa>." a={(x: React.ReactNode) => <a href="https://www.youtube.com/t/terms">{x}</a>} aa={(x: React.ReactNode) => <a href="https://policies.google.com/privacy">{x}</a>} aaa={(x: React.ReactNode) => <a href="https://myaccount.google.com/connections">{x}</a>} /></p>
    </>}
    <h2>{t("Cookies")}</h2>
    <p>{t("One cookie keeps you signed in for up to 60 days. Another lasts at most ten minutes while you sign in with Google. Both are needed for signing in, which is why there’s no cookie banner.")}</p>
    <h2>{t("Your choices")}</h2>
    <p><T k="You can switch off tips and delete your account from the account page. Deleting removes your profile, usage, brand kits, autopilots and channel keys at once. We keep payment amounts without your name, because tax rules ask for them. For a copy of your data, or anything else, write to <a>{contact}</a>." vars={{ contact: BRAND.contact }} a={(x: React.ReactNode) => <a href={`mailto:${BRAND.contact}`}>{x}</a>} /></p>
    <h2>{t("Children")}</h2>
    <p>{t("{name} isn’t meant for anyone under 16.", { name: BRAND.name })}</p>
  </Text>
);
}
