import type { Metadata } from "next";
import { Text } from "@/components/page";
import { BRAND, PLANS } from "@/lib/plans";
export const metadata: Metadata = { title: "Terms" };
export default () => (
  <Text title="Terms" updated="December 25, 2026">
    <p>These terms are between you and {BRAND.operator || `the operator of ${BRAND.name}`}. By creating an account you agree to them.</p>
    <h2>Your videos</h2>
    <p>You keep every right to your videos and clips. Only use recordings you made or have permission to cut and publish. That includes the people in them, the music and any footage you add.</p>
    <h2>What you can’t do</h2>
    <ul><li>Use {BRAND.name} on content that is illegal, sexualizes minors, or harasses someone.</li><li>Cut someone’s words so they appear to say something they didn’t.</li><li>Get around plan limits, share one account across a company, or resell access.</li><li>Attack or overload the service.</li></ul>
    <p>We can close accounts that do. If it’s a misunderstanding, write to us and a person will look at it.</p>
    <h2>AI voices and suggestions</h2>
    <p>Titles, scores and scripts come from software and can be wrong. Check them before you post. Topic videos use a synthetic voice, and most networks ask you to label that.</p>
    <h2>No promise of views</h2>
    <p>We help you find and finish clips. We can’t promise how they perform.</p>
    <h2>Plans and payment</h2>
    <p>The free plan has {PLANS.free.exports} exports a month. Paid plans have a monthly limit, shown on the pricing page. Plans renew automatically until you cancel. You can cancel at any time from your account page and keep the plan until the period ends. We email you a week before a yearly plan renews, and at least 30 days before any price change.</p>
    <p>Polar Software sells the plans as merchant of record and handles payment, tax and receipts. Its terms apply to the purchase. Refunds follow our <a href="/refunds">refund policy</a>.</p>
    <h2>The service</h2>
    <p>{BRAND.name} runs on your own device, so speed depends on it, and some browsers can’t run every part. Keep your original recordings. We provide the service as it is, without a guarantee that it is always available or free of errors.</p>
    <h2>Liability</h2>
    <p>As far as the law allows, we’re not liable for lost profits, lost data or indirect damage, and our total liability is limited to what you paid in the 12 months before the claim. Nothing here limits rights you have as a consumer where you live.</p>
    <h2>Changes</h2>
    <p>If we change these terms in a way that matters, we email you 30 days before. If you don’t agree, you can cancel.</p>
    <h2>Contact</h2>
    <p><a href={`mailto:${BRAND.contact}`}>{BRAND.contact}</a></p>
  </Text>
);
