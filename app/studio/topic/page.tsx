import type { Metadata } from "next";
import { Header } from "@/components/shell";
import { Topic } from "@/components/topic";
export const metadata: Metadata = { title: "Make a video from a topic", description: "Type a topic or pick one people are talking about today. Loudcut writes a short script, reads it aloud and makes the captioned video in your browser.", alternates: { canonical: "/studio/topic" } };
export default () => <div className="dark min-h-dvh bg-cola text-milk"><Header tone="dark" /><main><Topic /></main></div>;
