import { CircleCheck, CircleX, Info, TriangleExclamationPoint, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export interface NodeSpec {
  id: "ask" | "model" | "g1" | "g2" | "g3" | "paid";
  Icon: LucideIcon;
  number?: string;
  title: string;
  sub: string;
  kind: "start" | "model" | "code" | "chain" | "end";
  /** What this step checks or holds, one short line each. */
  lines?: string[];
  /** Stops recorded at this gate; undefined is unknown. */
  stopped?: number | "none";
  lowerBound?: boolean;
  extra?: ReactNode;
  explain: string;
  /** Click filters the ledger to what this gate stopped. */
  onSelect?: () => void;
  selected?: boolean;
  dim?: boolean;
  accessibleName: string;
}

const KIND: Record<NodeSpec["kind"], string> = {
  start: "border-hairline bg-surface",
  model: "border-dashed border-control bg-page",
  code: "border-ink bg-surface",
  chain: "border-gold-line bg-gold-soft",
  end: "border-paid/40 bg-paid-soft",
};

export function StopCount({ n, lowerBound }: { n?: number | "none"; lowerBound?: boolean }) {
  if (n === "none") return null;
  if (n === undefined)
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-pending">
        <TriangleExclamationPoint aria-hidden className="size-3.5" /> stops unknown
      </span>
    );
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold ${n > 0 ? "text-refused" : "text-ink-muted"}`}>
      <CircleX aria-hidden className="size-3.5" />
      <span className="tabular">
        {lowerBound ? "at least " : ""}
        {n} stopped
      </span>
    </span>
  );
}

/** One step of the gate path. Gates are buttons that filter the ledger; the rest are plain boxes. */
export function GateNode({ node, compact }: { node: NodeSpec; compact: boolean }) {
  const body = (
    <>
      <span className="flex items-start gap-2.5">
        <node.Icon aria-hidden className={`mt-0.5 size-5 shrink-0 ${node.kind === "end" ? "text-paid" : node.kind === "model" ? "text-ink-muted" : "text-ink"}`} strokeWidth={1.75} />
        <span className="min-w-0 pr-7">
          <span className="block text-sm font-bold leading-snug text-ink">
            {node.number && <span className="mr-1">{node.number}</span>}
            {node.title}
          </span>
          <span className="block text-xs text-ink-muted">{node.sub}</span>
        </span>
      </span>
      {compact && node.lines && node.kind !== "end" && <p className="mt-1.5 text-xs leading-snug text-ink-muted">{node.lines.join(" · ")}</p>}
      {!compact && node.lines && node.kind !== "end" && (
        <ul className="mt-2 grid gap-0.5 text-xs leading-snug text-ink-muted">
          {node.lines.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
      {node.extra && <div className="mt-3">{node.extra}</div>}
      {node.stopped !== "none" && node.kind !== "start" && node.kind !== "model" && node.kind !== "end" && (
        <span className="mt-2 block">
          <StopCount n={node.stopped} lowerBound={node.lowerBound} />
        </span>
      )}
      {node.kind === "end" && node.lines && (
        <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-paid">
          <CircleCheck aria-hidden className="size-3.5" />
          {node.lines[0]}
        </span>
      )}
    </>
  );
  const cls = `relative block w-full rounded-2xl border p-3.5 text-left transition-[opacity,box-shadow] duration-200 ${KIND[node.kind]} ${node.dim ? "opacity-45" : ""} ${
    node.selected ? "ring-2 ring-ink ring-offset-2 ring-offset-surface" : ""
  }`;
  return (
    <div className={`group relative ${compact ? "" : "lg:h-full"}`}>
      {node.onSelect ? (
        <button type="button" onClick={node.onSelect} aria-pressed={node.selected} aria-label={node.accessibleName} className={`${cls} min-h-11 hover:shadow-[var(--shadow-card)] ${compact ? "" : "lg:h-full"}`}>
          {body}
        </button>
      ) : (
        <div className={`${cls} ${compact ? "" : "lg:h-full"}`} role="group" aria-label={node.accessibleName}>
          {body}
        </div>
      )}
      <details className="absolute right-2 top-2 text-left">
        <summary className="flex size-7 cursor-pointer list-none items-center justify-center rounded-full text-ink-muted hover:bg-surface hover:text-ink" aria-label={`What ${node.title} means`}>
          <Info aria-hidden className="size-4" />
        </summary>
        <p className="absolute right-0 z-20 mt-1 w-64 rounded-xl border border-hairline bg-surface p-3 text-xs leading-relaxed text-ink shadow-[var(--shadow-overlay)]">{node.explain}</p>
      </details>
    </div>
  );
}
