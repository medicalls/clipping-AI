"use client";
import { useT } from "@/lib/i18n";
import { Page } from "@/components/page";
export default function View() {
  const t = useT();
  return (<Page><div className="mx-auto min-h-[50dvh] max-w-4xl px-4 py-20 sm:px-6"><h1 className="display text-5xl sm:text-6xl">{t("No more tips")}</h1><p className="mt-5 max-w-xl text-lg">{t("You’ll only hear from us about sign-in codes and payments. You can turn tips back on from your account.")}</p></div></Page>);
}
