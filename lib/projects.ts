"use client";
import type { Clip, SourceInfo, Transcript } from "./engine/types";

// Work is kept in this browser. The video itself isn't copied: Chrome and Edge remember where it is, other browsers ask for it again.
export type Project = { id: string; name: string; size: number; saved: number; info: SourceInfo; transcript: Transcript; clips: Clip[]; handle?: FileSystemFileHandle; demo?: boolean };

const db = () => new Promise<IDBDatabase>((resolve, reject) => {
  const r = indexedDB.open("loudcut", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("projects", { keyPath: "id" });
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => { const r = f(d.transaction("projects", mode).objectStore("projects")); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
}
export const listProjects = async () => (await run<Project[]>("readonly", (s) => s.getAll())).sort((a, b) => b.saved - a.saved);
export const saveProject = (p: Project) => run("readwrite", (s) => s.put({ ...p, saved: Date.now() }));
export const removeProject = (id: string) => run("readwrite", (s) => s.delete(id));
export const fingerprint = (f: File) => `${f.name}:${f.size}`;

export async function reopen(p: Project): Promise<File | null> {
  try {
    const h = p.handle as any;
    if (!h) return null;
    if ((await h.queryPermission({ mode: "read" })) !== "granted" && (await h.requestPermission({ mode: "read" })) !== "granted") return null;
    const f: File = await h.getFile();
    return fingerprint(f) === p.id.replace(/:remake$/, "") ? f : null;
  } catch { return null; }
}
