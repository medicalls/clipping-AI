"use client";
import { Header } from "@/components/shell";
import { Login } from "@/components/login";
export default function View() {
  return (<div className="min-h-dvh bg-gum"><Header tone="gum" /><main className="mx-auto max-w-md px-4 py-10 sm:py-16"><Login /></main></div>);
}
