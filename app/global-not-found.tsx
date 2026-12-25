import "./globals.css";
import { LangProvider } from "@/lib/i18n";
import View from "@/views/notfound";
export const metadata = { title: "Page not found | Loudcut", robots: { index: false } };
export default () => <html lang="en"><body><LangProvider lang="en" words={{}}><View /></LangProvider></body></html>;
