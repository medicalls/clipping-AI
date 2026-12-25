import type { Metadata } from "next";
import { Page } from "@/components/page";
import { Pricing } from "@/components/pricing";
import { PLANS } from "@/lib/plans";
export const metadata: Metadata = { title: "Pricing", description: `Free with ${PLANS.free.exports} exports a month. Creator is $${PLANS.creator.month} a month. No credits to count.`, alternates: { canonical: "/pricing" } };
export default () => (
  <Page>
    <Pricing heading="h1" />
    <section className="mx-auto max-w-3xl px-4 pb-24 sm:px-6">
      <h2 className="display text-3xl sm:text-4xl">Before you pay</h2>
      <dl className="mt-6 space-y-6 text-lg [&_dt]:font-bold">
        <div><dt>What counts as an export?</dt><dd>One finished clip that you download. Exporting the same clip again in the same month doesn’t count twice, so you can fix a typo for free.</dd></div>
        <div><dt>Do I pay for clips I don’t like?</dt><dd>No. Finding, previewing and editing are free. Only the clips you export count.</dd></div>
        <div><dt>How do I cancel?</dt><dd>From your account page, at any time. You keep your plan until the end of the period you paid for. We email you a week before a yearly plan renews.</dd></div>
        <div><dt>Is tax included?</dt><dd>Polar, our payment partner, adds sales tax or VAT where the law asks for it. You see the total before you pay.</dd></div>
        <div><dt>Can I get my money back?</dt><dd>Yes, within 14 days of your first payment. See the <a className="underline underline-offset-4" href="/refunds">refund policy</a>.</dd></div>
      </dl>
    </section>
  </Page>
);
