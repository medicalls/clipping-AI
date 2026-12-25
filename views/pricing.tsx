"use client";
import { Link, T, useT } from "@/lib/i18n";
import { Page } from "@/components/page";
import { Pricing } from "@/components/pricing";
import { PLANS } from "@/lib/plans";
export default function View() {
  const t = useT();
  return (
  <Page>
    <Pricing heading="h1" />
    <section className="mx-auto max-w-3xl px-4 pb-24 sm:px-6">
      <h2 className="display text-3xl sm:text-4xl">{t("Before you pay")}</h2>
      <dl className="mt-6 space-y-6 text-lg [&_dt]:font-bold">
        <div><dt>{t("What counts as an export?")}</dt><dd>{t("One finished clip that you download. Exporting the same clip again in the same month doesn’t count twice, so you can fix a typo for free. A second dubbed language counts as another clip.")}</dd></div>
        <div><dt>{t("Do I pay for clips I don’t like?")}</dt><dd>{t("No. Finding, previewing and editing are free. Only the clips you export count.")}</dd></div>
        <div><dt>{t("How do I cancel?")}</dt><dd>{t("From your account page, at any time. You keep your plan until the end of the period you paid for. We email you a week before a yearly plan renews.")}</dd></div>
        <div><dt>{t("Is tax included?")}</dt><dd>{t("Polar, our payment partner, adds sales tax or VAT where the law asks for it. You see the total before you pay.")}</dd></div>
        <div><dt>{t("Can I get my money back?")}</dt><dd><T k="Yes, within 14 days of your first payment. See the <a>refund policy</a>." a={(x: React.ReactNode) => <Link className="underline underline-offset-4" href="/refunds">{x}</Link>} /></dd></div>
      </dl>
    </section>
  </Page>
);
}
