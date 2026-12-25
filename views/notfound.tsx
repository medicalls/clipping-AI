"use client";
import { Link, useT } from "@/lib/i18n";
import { Page } from "@/components/page";
export default function View() {
  const t = useT();
  return (<Page><div className="mx-auto min-h-[60dvh] max-w-4xl px-4 py-20 sm:px-6"><h1 className="display text-5xl sm:text-7xl">{t("We cut this page")}</h1><p className="mt-5 text-lg">{t("There’s nothing at this address.")}</p><Link href="/studio" className="btn btn-main mt-8">{t("Open the studio")}</Link></div></Page>);
}
