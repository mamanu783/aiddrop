import { Check, CircleX } from "lucide-react";

export type StepState = "todo" | "now" | "done" | "failed";

/** Numbered steps next to the action that started them, each with its own state in words. */
export function Stepper({ steps, label }: { steps: { label: string; state: StepState }[]; label: string }) {
  const words: Record<StepState, string> = { todo: "not started", now: "in progress", done: "done", failed: "stopped" };
  return (
    <ol aria-label={label} className="grid gap-2.5">
      {steps.map((s, i) => (
        <li key={s.label} className="flex items-center gap-3 text-sm" aria-current={s.state === "now" ? "step" : undefined}>
          <span
            className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold tabular ${
              s.state === "done"
                ? "border-paid bg-paid text-surface"
                : s.state === "failed"
                  ? "border-refused bg-refused text-surface"
                  : s.state === "now"
                    ? "border-ink bg-gold text-ink"
                    : "border-control bg-surface text-ink-muted"
            }`}
          >
            {s.state === "done" ? <Check aria-hidden className="size-4" /> : s.state === "failed" ? <CircleX aria-hidden className="size-4" /> : i + 1}
          </span>
          <span className={s.state === "todo" ? "text-ink-muted" : "font-semibold text-ink"}>{s.label}</span>
          <span className="ml-auto text-xs text-ink-muted">{words[s.state]}</span>
        </li>
      ))}
    </ol>
  );
}
