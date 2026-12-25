"use client";
import { Header } from "@/components/shell";
import { Topic } from "@/components/topic";
export default function View() {
  return (<div className="dark min-h-dvh bg-cola text-milk"><Header tone="dark" /><main><Topic /></main></div>);
}
