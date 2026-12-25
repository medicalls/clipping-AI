import type { CSSProperties, ReactNode } from "react";

const TOP = [92, 70, 54, 64, 88, 60, 50, 66, 94];

export function Mouth({ state = "rest", teeth = 9, tooth, className = "", children }: { state?: "rest" | "open" | "bite" | "chew"; teeth?: number; tooth?: string; className?: string; children?: ReactNode }) {
  const row = (side: "top" | "bottom") => (
    <div className={`teeth teeth-${side}`} aria-hidden>
      {Array.from({ length: teeth }, (_, i) => (
        <span key={i} className="tooth" style={{ "--h": TOP[(side === "top" ? i : i + 3) % TOP.length], "--i": i } as CSSProperties} />
      ))}
    </div>
  );
  return (
    <div className={`mouth ${className}`} data-state={state} style={tooth ? ({ "--tooth": tooth } as CSSProperties) : undefined}>
      {row("top")}
      {children}
      {row("bottom")}
    </div>
  );
}
