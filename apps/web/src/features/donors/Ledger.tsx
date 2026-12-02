import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAccount } from "wagmi";

import { Notice } from "../../ui/Notice.js";
import { Skeleton } from "../../ui/Skeleton.js";
import { ui } from "../../ui/styles.js";
import { useNow } from "../../ui/useNow.js";
import type { LedgerData } from "./DonorDashboard.js";
import { LedgerRow } from "./LedgerRow.js";
import { filterRows, type Filter, type LedgerRow as Row } from "./ledgerRows.js";
import { RowSheet } from "./RowSheet.js";

const CHIPS: [Filter, string][] = [
  ["all", "All"],
  ["paid", "Paid"],
  ["refused", "Refused"],
  ["exceptions", "Exceptions"],
  ["pauses", "Pauses"],
  ["setup", "Setup"],
];
const GATE_LABEL: Partial<Record<Filter, string>> = { gate1: "Stopped at ①", gate2: "Stopped at ②", gate3: "Stopped at ② or ③" };
const PAGE = 20;

/** The public ledger: every grant, refusal, exception and pause, newest first, each linked to the explorer. */
export function Ledger({ data, filter, setFilter }: { data: LedgerData; filter: Filter; setFilter: (f: Filter) => void }) {
  const { address } = useAccount();
  const now = useNow();
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<Row>();
  const seen = useRef<Set<string>>();
  const rows = data.rows;
  useEffect(() => {
    if (rows && !seen.current) seen.current = new Set(rows.map((r) => r.id));
  }, [rows]);
  useEffect(() => {
    const clear = (e: KeyboardEvent) => e.key === "Escape" && GATE_LABEL[filter] && !open && setFilter("all");
    window.addEventListener("keydown", clear);
    return () => window.removeEventListener("keydown", clear);
  }, [filter, open, setFilter]);

  const visible = rows ? filterRows(rows, filter) : [];
  const unknown = Boolean(data.events.error);
  const empty = rows !== undefined && filterRows(rows, "all").length === 0;

  return (
    <section id="ledger" aria-labelledby="ledger-title" className="scroll-mt-32">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className={ui.eyebrow}>Read from QoreChain testnet</p>
          <h2 id="ledger-title" className={`${ui.h2} mt-2`}>
            The ledger
          </h2>
        </div>
        <details className="group max-w-md text-sm text-ink-muted">
          <summary className="cursor-pointer list-none font-semibold text-ink underline decoration-control underline-offset-4 group-open:decoration-ink">What's recorded?</summary>
          <p className="mt-2">Grants and refused payments come from the chain's transaction index; refusals, exceptions and pauses from the campaign contract's events. Each row links to QoreChain's explorer.</p>
        </details>
      </div>

      <div role="group" aria-label="Filter the ledger" className="mb-4 flex flex-wrap gap-2">
        {CHIPS.map(([f, label]) => {
          const count = rows ? filterRows(rows, f).length : undefined;
          return (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => (setFilter(f), setShown(PAGE))}
              className={`min-h-9 rounded-full border px-4 text-[13px] font-semibold transition-colors ${filter === f ? "border-ink bg-ink text-surface" : "border-control bg-surface text-ink hover:border-ink"}`}
            >
              {label}
              {count !== undefined && <span className="tabular ml-1.5 opacity-80">{count}</span>}
            </button>
          );
        })}
        {GATE_LABEL[filter] && (
          <button type="button" onClick={() => setFilter("all")} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-gold-line bg-gold-soft px-4 text-[13px] font-semibold text-ink">
            {GATE_LABEL[filter]}
            <X aria-hidden className="size-3.5" />
            <span className="sr-only">: clear this filter</span>
          </button>
        )}
      </div>

      <div className="grid gap-3">
        {unknown && <Notice tone="warning">Couldn't read the history from the chain. This list is unknown, not empty. Retrying in 20 s.</Notice>}
        {data.executions.error && !unknown && <Notice tone="warning">Couldn't read the agent's payments from the chain, so grants and refused payments are missing below. Retrying in 20 s.</Notice>}
        {data.executions.data && !data.executions.data.complete && <Notice tone="warning">The agent made more payments than this page reads; the lists of payments are incomplete.</Notice>}
      </div>

      <div className={`${ui.card} mt-3 overflow-hidden`}>
        <div className="hidden border-b border-hairline bg-page px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.12em] text-ink-muted md:grid md:grid-cols-[11rem_6rem_10.5rem_1fr_3.5rem_6.5rem_2rem] md:gap-x-4" aria-hidden>
          <span>Outcome</span>
          <span>Amount</span>
          <span>Account</span>
          <span>Why</span>
          <span>①②③</span>
          <span>When</span>
          <span />
        </div>
        {!rows && !unknown ? (
          <ul aria-label="Loading the ledger" aria-busy="true">
            {Array.from({ length: 5 }, (_, i) => (
              <li key={i} className="flex items-center gap-4 border-b border-hairline px-5 py-4 last:border-b-0">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-4 flex-1" />
              </li>
            ))}
            <li className="sr-only">Reading the campaign from QoreChain…</li>
          </ul>
        ) : empty ? (
          <p className="px-5 py-8 text-[15px] text-ink-muted">No grants or refusals yet. They appear here seconds after they happen, each with a link to QoreChain's explorer.</p>
        ) : rows && visible.length === 0 ? (
          <p className="px-5 py-8 text-[15px] text-ink-muted">
            Nothing recorded under this filter yet.{" "}
            <button type="button" className={ui.link} onClick={() => setFilter("all")}>
              Show all
            </button>
          </p>
        ) : (
          <ul aria-label="Ledger rows">
            {visible.slice(0, shown).map((r) => (
              <LedgerRow key={r.id} row={r} now={now} you={Boolean(address && r.household?.toLowerCase() === address.toLowerCase())} isNew={Boolean(seen.current && !seen.current.has(r.id))} onOpen={() => setOpen(r)} />
            ))}
          </ul>
        )}
      </div>
      {visible.length > shown && (
        <div className="mt-4 text-center">
          <button type="button" className={ui.secondary} onClick={() => setShown((s) => s + PAGE)}>
            Show {Math.min(PAGE, visible.length - shown)} more
          </button>
        </div>
      )}

      <p className="mt-6 max-w-4xl border-l-2 border-gold-line pl-4 text-sm leading-relaxed text-ink-muted">
        <strong className="text-ink">Recorded on chain:</strong> every grant the agent's key paid or tried, every exception, every pause, and refusals for registered households (up to 3 per household and 60 in all each hour).{" "}
        <strong className="text-ink">Not recorded:</strong> requests from accounts no officer registered, and requests the backend turned away before checking (for example, too many messages). No names or ID numbers are stored anywhere.
      </p>
      <RowSheet row={open} onClose={() => setOpen(undefined)} />
    </section>
  );
}
