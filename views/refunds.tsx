"use client";
import { Link, T, useT } from "@/lib/i18n";
import { Text } from "@/components/page";
import { BRAND } from "@/lib/plans";
export default function View() {
  const t = useT();
  return (
  <Text title={t("Refunds")} updated={Date.UTC(2026, 11, 25, 12)}>
    <p>{t("If a paid plan isn’t for you, ask within 14 days of your first payment and you get all of it back. You don’t need a reason, and it doesn’t matter how many clips you exported.")}</p>
    <h2>{t("Forgot to cancel a yearly plan?")}</h2>
    <p>{t("We email you a week before it renews. If you still missed it, write within 14 days of the renewal and we refund that year.")}</p>
    <h2>{t("How to ask")}</h2>
    <p><T k="Write to <a>{contact}</a> from the address on your account. Refunds go back to the card you used, through Polar." vars={{ contact: BRAND.contact }} a={(x: React.ReactNode) => <a href={`mailto:${BRAND.contact}`}>{x}</a>} /></p>
    <h2>{t("Canceling")}</h2>
    <p><T k="Canceling stops the next payment. It takes a few seconds on your <a>account page</a>, and you keep the plan until the period you paid for ends." a={(x: React.ReactNode) => <Link href="/account">{x}</Link>} /></p>
  </Text>
);
}
