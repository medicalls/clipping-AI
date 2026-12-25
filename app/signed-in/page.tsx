import type { Metadata } from "next";
import { CloseWindow } from "@/components/close-window";
export const metadata: Metadata = { title: "Signed in", robots: { index: false } };
export default () => <main className="grid min-h-dvh place-items-center bg-gum p-6 text-center"><div><h1 className="display text-5xl">You’re in</h1><p className="mt-4 text-lg">Close this window to go back to your clip.</p><CloseWindow /></div></main>;
