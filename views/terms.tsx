"use client";
import { Link, T, useT } from "@/lib/i18n";
import { Text } from "@/components/page";
import { BRAND, PLANS, YOUTUBE } from "@/lib/plans";
export default function View() {
  const t = useT();
  return (
  <Text title={t("Terms")} updated={Date.UTC(2026, 11, 26, 12)}>
    <p>{t("These terms are between you and {name}. By creating an account you agree to them.", { name: BRAND.operator || t("the operator of {name}", { name: BRAND.name }) })}</p>
    <h2>{t("Your videos and pictures")}</h2>
    <p>{t("You keep every right to your videos, clips and ads. Only use recordings, photos and product videos you made or have permission to use. That includes the people in them, the music and any footage you add.")}</p>
    <h2>{t("What you can’t do")}</h2>
    <ul><li>{t("Use {name} on content that is illegal, sexualizes minors, or harasses someone.", { name: BRAND.name })}</li><li>{t("Cut someone’s words so they appear to say something they didn’t.")}</li><li>{t("Get around plan limits, share one account across a company, or resell access.")}</li><li>{t("Attack or overload the service.")}</li></ul>
    <p>{t("We can close accounts that do. If it’s a misunderstanding, write to us and a person will look at it.")}</p>
    <h2>{t("AI voices and suggestions")}</h2>
    <p>{t("Titles, scores and scripts come from software and can be wrong. Check them before you post. Ads must be true: check prices and claims, and never present a made-up customer as a real one.")}</p>
    <p>{t("The voices, and pictures marked “Made with AI”, are made by software. Most networks and some countries ask you to say so when you post.")}</p>
    <p>{t("The voices come from the Supertonic model, which has its own license. You may not use the voices, or let others use them, to:")}</p>
    <ul><li>{t("break any law or anyone’s rights,")}</li><li>{t("exploit or harm minors in any way,")}</li><li>{t("make or spread false information to harm others,")}</li><li>{t("make or spread personal information that could harm someone,")}</li><li>{t("make or spread content without saying plainly that a machine made it,")}</li><li>{t("defame, belittle or harass others,")}</li><li>{t("impersonate someone, such as with a deepfake, without their consent,")}</li><li>{t("make fully automated decisions that affect someone’s legal rights or create binding obligations,")}</li><li>{t("discriminate against people because of how they behave, who they are, or traits the law protects,")}</li><li>{t("exploit the weaknesses of a group because of age, social situation, or physical or mental condition,")}</li><li>{t("give medical advice or interpret medical results,")}</li><li>{t("support decisions by courts, police, immigration or asylum services, such as predicting whether someone will commit fraud or a crime.")}</li></ul>
    <p><T k="The full license is <a>here</a>." a={(x: React.ReactNode) => <a href="/voice/LICENSE.txt">{x}</a>} /></p>
    <h2>{t("No promise of views")}</h2>
    <p>{t("We help you find and finish clips. We can’t promise how they perform.")}</p>
    {YOUTUBE && <>
    <h2>{t("Posting to YouTube")}</h2>
    <p><T k="If you connect a channel, Loudcut uploads the videos you approve, or every video of a series where you switched approval off. You answer for what your channel posts. By connecting it you also accept the <a>YouTube Terms of Service</a>." a={(x: React.ReactNode) => <a href="https://www.youtube.com/t/terms">{x}</a>} /></p>
    </>}
    <h2>{t("Plans and payment")}</h2>
    <p>{t("The free plan has {exports} exports a month. Paid plans have a monthly limit, shown on the pricing page. The launch offer takes half off your first two monthly payments, then the full price applies. Plans renew automatically until you cancel. You can cancel at any time from your account page and keep the plan until the period ends. We email you a week before a yearly plan renews, and at least 30 days before any price change.", { exports: PLANS.free.exports })}</p>
    <p><T k="Polar Software sells the plans as merchant of record and handles payment, tax and receipts. Its terms apply to the purchase. Refunds follow our <a>refund policy</a>." a={(x: React.ReactNode) => <Link href="/refunds">{x}</Link>} /></p>
    <h2>{t("The service")}</h2>
    <p>{t("{name} runs on your own device, so speed depends on it, and some browsers can’t run every part. Keep your original recordings. We provide the service as it is, without a guarantee that it is always available or free of errors.", { name: BRAND.name })}</p>
    <h2>{t("Liability")}</h2>
    <p>{t("As far as the law allows, we’re not liable for lost profits, lost data or indirect damage, and our total liability is limited to what you paid in the 12 months before the claim. Nothing here limits rights you have as a consumer where you live.")}</p>
    <h2>{t("Changes")}</h2>
    <p>{t("If we change these terms in a way that matters, we email you 30 days before. If you don’t agree, you can cancel.")}</p>
    <h2 id="contact">{t("Contact")}</h2>
    <p><a href={`mailto:${BRAND.contact}`}>{BRAND.contact}</a></p>
  </Text>
);
}
