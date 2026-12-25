import type { Metadata } from "next";
import { Account } from "@/components/account";
import { Page } from "@/components/page";
export const metadata: Metadata = { title: "Account", robots: { index: false } };
export default () => <Page><Account /></Page>;
