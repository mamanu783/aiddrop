import { CircleCheck, CircleX, Hourglass, Info, TriangleExclamationPoint, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type Tone = "info" | "ok" | "pending" | "warning" | "refused";

/** Each status has one fixed colour, one icon and a word for screen readers: never colour alone. */
export const TONES: Record<Tone, { box: string; text: string; Icon: LucideIcon; word: string }> = {
  info: { box: "bg-sunken border-hairline", text: "text-ink", Icon: Info, word: "Note" },
  ok: { box: "bg-paid-soft border-paid/30", text: "text-paid", Icon: CircleCheck, word: "Done" },
  pending: { box: "bg-pending-soft border-pending/30", text: "text-pending", Icon: Hourglass, word: "Waiting" },
  warning: { box: "bg-pending-soft border-pending/30", text: "text-pending", Icon: TriangleExclamationPoint, word: "Warning" },
  refused: { box: "bg-refused-soft border-refused/30", text: "text-refused", Icon: CircleX, word: "Refused" },
};

/** A plain-English status or refusal message, with its icon. */
export function Notice({ tone = "info", children, className = "" }: { tone?: Tone; children: ReactNode; className?: string }) {
  const t = TONES[tone];
  return (
    <div role={tone === "refused" ? "alert" : "status"} className={`flex items-start gap-3 rounded-[var(--radius-control)] border px-4 py-3 text-[15px] leading-relaxed ${t.box} ${className}`}>
      <t.Icon aria-hidden className={`mt-0.5 size-5 shrink-0 ${t.text}`} strokeWidth={1.75} />
      <div className="min-w-0 text-ink">
        <span className="sr-only">{t.word}: </span>
        {children}
      </div>
    </div>
  );
}
