import { CircleCheck, CirclePause, CirclePlay, CircleX, ExternalLink, Hourglass, ShieldCheck, UserCheck, Users, type LucideIcon } from "lucide-react";

import { txLink } from "../../chain/rest.js";
import { AddressShort } from "../../ui/AddressShort.js";
import { qorFromWei, timeAgo, utcDateTime } from "../../ui/format.js";
import type { Dot, LedgerRow as Row } from "./ledgerRows.js";

const LOOK: Record<Row["kind"], { Icon: LucideIcon; color: string }> = {
  paid: { Icon: CircleCheck, color: "text-paid" },
  exceptionPaid: { Icon: CircleCheck, color: "text-paid" },
  refused: { Icon: CircleX, color: "text-refused" },
  chainRefused: { Icon: CircleX, color: "text-refused" },
  requested: { Icon: Hourglass, color: "text-pending" },
  paused: { Icon: CirclePause, color: "text-pending" },
  resumed: { Icon: CirclePlay, color: "text-ink" },
  registered: { Icon: UserCheck, color: "text-ink" },
  revoked: { Icon: CircleX, color: "text-refused" },
  officerAdded: { Icon: Users, color: "text-ink" },
  officerRemoved: { Icon: Users, color: "text-ink" },
};

export function rowLook(row: Row) {
  if (row.kind === "requested" && row.reason !== "waiting for the NGO") return { Icon: ShieldCheck, color: "text-ink" };
  if (row.kind === "refused" && row.code === 5) return { Icon: ShieldCheck, color: "text-refused" };
  return LOOK[row.kind];
}

const DOT: Record<Dot, { cls: string; word: string }> = {
  pass: { cls: "bg-paid-fill border-paid-fill", word: "passed" },
  stop: { cls: "bg-refused border-refused", word: "stopped" },
  wait: { cls: "bg-surface border-pending border-2", word: "waiting" },
  none: { cls: "bg-surface border-control", word: "not reached" },
};

/** Three dots for gates ①②③: which passed, which stopped the attempt, which it never reached. */
export function GateStrip({ strip }: { strip: Row["strip"] }) {
  if (!strip) return <span className="text-xs text-ink-muted max-md:hidden">—</span>;
  return (
    <span className="inline-flex items-center gap-1" role="img" aria-label={strip.map((d, i) => `gate ${i + 1} ${DOT[d].word}`).join(", ")}>
      {strip.map((d, i) => (
        <span key={i} className={`size-2.5 rounded-full border ${DOT[d].cls}`} />
      ))}
    </span>
  );
}

/** One ledger row: outcome first, then amount, who, why, the gate strip, when, and the explorer link. */
export function LedgerRow({ row, now, you, isNew, onOpen }: { row: Row; now: number; you: boolean; isNew: boolean; onOpen: () => void }) {
  const { Icon, color } = rowLook(row);
  const when = row.timeMs !== undefined ? timeAgo(row.timeMs, now) : row.block !== undefined ? `block ${row.block.toLocaleString("en-GB")}` : "";
  return (
    <li
      onClick={onOpen}
      className={`grid cursor-pointer grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-b border-hairline px-4 py-3 last:border-b-0 hover:bg-page sm:px-5 md:grid-cols-[11rem_6rem_10.5rem_1fr_3.5rem_6.5rem_2rem] ${isNew ? "animate-row-in bg-gold-soft" : ""}`}
    >
      <button type="button" onClick={(e) => (e.stopPropagation(), onOpen())} className="flex min-h-8 items-center gap-2 text-left text-sm font-semibold text-ink">
        <Icon aria-hidden className={`size-[18px] shrink-0 ${color}`} strokeWidth={1.9} />
        <span>
          {row.outcome}
          <span className="sr-only">: show details</span>
        </span>
      </button>
      <span className="tabular text-right text-sm font-semibold text-ink md:order-none md:text-left">{qorFromWei(row.amountWei) ?? ""}</span>
      <span className="col-span-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 md:contents">
        <span className="flex items-center text-sm text-ink-muted">
          {row.household ? <AddressShort address={row.household} you={you} /> : row.officer ? <AddressShort address={row.officer} /> : <span>the NGO</span>}
        </span>
        <span aria-hidden className="text-ink-muted md:hidden">·</span>
        <span className="text-sm text-ink-muted">
          {row.reason}
          {row.stoppedAt && <span className="text-ink"> · stopped at {row.stoppedAt === "2or3" ? "② or ③" : row.stoppedAt === 1 ? "①" : "②"}</span>}
        </span>
      </span>
      <span className="md:justify-self-start">
        <GateStrip strip={row.strip} />
      </span>
      <span className="tabular text-right text-xs text-ink-muted md:text-left" title={row.timeMs !== undefined ? utcDateTime(new Date(row.timeMs)) : undefined}>
        {when}
      </span>
      {row.txHash ? (
        <a href={txLink(row.txHash)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="hidden size-8 items-center justify-center rounded-md text-ink-muted hover:bg-sunken hover:text-ink md:inline-flex" aria-label="Open the transaction in the explorer">
          <ExternalLink aria-hidden className="size-4" />
        </a>
      ) : (
        <span className="hidden md:block" />
      )}
    </li>
  );
}
