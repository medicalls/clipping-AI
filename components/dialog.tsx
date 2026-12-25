"use client";
import { useT } from "@/lib/i18n";
import { useEffect, useRef, type ReactNode } from "react";

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }} aria-label={t(title)}
      className="m-auto max-h-[92dvh] w-[min(460px,calc(100vw-32px))] overflow-y-auto rounded-frame bg-milk p-0 text-cola max-sm:mb-4">
      <div className="p-6 sm:p-8">
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="display text-3xl">{t(title)}</h2>
          <button onClick={() => ref.current?.close()} aria-label={t("Close")} className="-m-2 grid size-11 shrink-0 place-items-center"><svg viewBox="0 0 20 20" className="size-5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden><path d="m4 4 12 12M16 4 4 16" /></svg></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
