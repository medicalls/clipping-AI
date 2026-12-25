import type { ReactNode } from "react";
import { Footer, Header } from "./shell";

export const Page = ({ children, tone = "milk" }: { children: ReactNode; tone?: "milk" | "gum" }) => <><Header tone={tone} /><main>{children}</main><Footer /></>;
/** Long text: legal pages, guides, comparisons. */
export const Text = ({ title, updated, children }: { title: string; updated?: string; children: ReactNode }) => (
  <Page><article className="prose-page mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-20"><h1>{title}</h1>{updated && <p className="-mt-4 !text-base text-muted">Last updated {updated}</p>}{children}</article></Page>
);
