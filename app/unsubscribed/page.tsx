import type { Metadata } from "next";
import { Page } from "@/components/page";
export const metadata: Metadata = { title: "No more tips", robots: { index: false } };
export default () => <Page><div className="mx-auto min-h-[50dvh] max-w-4xl px-4 py-20 sm:px-6"><h1 className="display text-5xl sm:text-6xl">No more tips</h1><p className="mt-5 max-w-xl text-lg">You’ll only hear from us about sign-in codes and payments. You can turn tips back on from your account.</p></div></Page>;
