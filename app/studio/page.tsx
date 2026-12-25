import type { Metadata } from "next";
import { Header } from "@/components/shell";
import { Studio } from "@/components/studio";
export const metadata: Metadata = { title: "Studio", description: "Drop in a long video and get vertical, captioned clips. Everything runs in your browser." };
export default function Page() { return <div className="dark min-h-dvh bg-cola text-milk"><Header tone="dark" /><main><Studio /></main></div>; }
