"use client";
import { useEffect } from "react";
import * as engine from "@/lib/engine";
import * as moments from "@/lib/engine/moments";
import * as reframe from "@/lib/engine/reframe";
export default function Lab() { useEffect(() => { (window as any).lab = { ...engine, ...moments, ...reframe }; }, []); return <input id="f" type="file" />; }
