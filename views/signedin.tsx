"use client";
import { useT } from "@/lib/i18n";
import { CloseWindow } from "@/components/close-window";
export default function View() {
  const t = useT();
  return (<main className="grid min-h-dvh place-items-center bg-gum p-6 text-center"><div><h1 className="display text-5xl">{t("You’re in")}</h1><p className="mt-4 text-lg">{t("Close this window to go back to Loudcut.")}</p><CloseWindow /></div></main>);
}
