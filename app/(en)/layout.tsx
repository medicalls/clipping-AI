import "../globals.css";
import { LangProvider } from "@/lib/i18n";
export { base as metadata, viewport } from "@/lib/pages";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><LangProvider lang="en" words={{}}>{children}</LangProvider></body></html>;
}
