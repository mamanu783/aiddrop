import type { ReactNode } from "react";

const TONES = {
  info: { background: "#eef4ff", border: "#9bb8f0" },
  ok: { background: "#ecf8ef", border: "#8fd19e" },
  refused: { background: "#fff3f0", border: "#f0a597" },
} as const;

/** A plain-English status or refusal message. */
export function Notice({ tone = "info", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  const t = TONES[tone];
  return (
    <p role={tone === "refused" ? "alert" : "status"} style={{ background: t.background, border: `1px solid ${t.border}`, borderRadius: 8, padding: "0.6rem 0.8rem" }}>
      {children}
    </p>
  );
}
