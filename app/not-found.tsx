import Link from "next/link";
import { Page } from "@/components/page";
export default () => <Page><div className="mx-auto min-h-[60dvh] max-w-4xl px-4 py-20 sm:px-6"><h1 className="display text-5xl sm:text-7xl">We cut this page</h1><p className="mt-5 text-lg">There’s nothing at this address.</p><Link href="/studio" className="btn btn-main mt-8">Open the studio</Link></div></Page>;
