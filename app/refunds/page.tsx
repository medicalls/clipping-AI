import type { Metadata } from "next";
import { Text } from "@/components/page";
import { BRAND } from "@/lib/plans";
export const metadata: Metadata = { title: "Refunds" };
export default () => (
  <Text title="Refunds" updated="December 25, 2026">
    <p>If a paid plan isn’t for you, ask within 14 days of your first payment and you get all of it back. You don’t need a reason, and it doesn’t matter how many clips you exported.</p>
    <h2>Forgot to cancel a yearly plan?</h2>
    <p>We email you a week before it renews. If you still missed it, write within 14 days of the renewal and we refund that year.</p>
    <h2>How to ask</h2>
    <p>Write to <a href={`mailto:${BRAND.contact}`}>{BRAND.contact}</a> from the address on your account. Refunds go back to the card you used, through Polar.</p>
    <h2>Canceling</h2>
    <p>Canceling stops the next payment. It takes a few seconds on your <a href="/account">account page</a>, and you keep the plan until the period you paid for ends.</p>
  </Text>
);
