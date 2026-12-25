import type { Metadata } from "next";
import { Admin } from "@/components/admin";
import { Page } from "@/components/page";
export const metadata: Metadata = { title: "Admin", robots: { index: false } };
export default () => <Page><Admin /></Page>;
