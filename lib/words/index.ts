import type { Lang, Words } from "@/lib/msg";
import ar from "./ar.json";
import fr from "./fr.json";
/** One file for each language. The English text is the key. `npm run words` lists what's missing or no longer used. */
export const WORDS: Record<Lang, Words> = { en: {}, fr, ar };
