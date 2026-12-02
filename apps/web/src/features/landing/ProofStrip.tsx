import { RefreshCw, TriangleExclamationPoint } from "lucide-react";
import { useState, type ReactNode } from "react";

import { qorFromWei, timeAgo } from "../../ui/format.js";
import { Skeleton } from "../../ui/Skeleton.js";
import { useNow } from "../../ui/useNow.js";
import type { LedgerData } from "../donors/DonorDashboard.js";
import { CapBar } from "../gates/CapBar.js";
import { paidTodayWei } from "../gates/gateCounts.js";

function Figure({ value, loading, children }: { value?: string; loading: boolean; children: ReactNode }) {
  return (
    <div className="bg-surface px-5 py-5">
      <p className="font-serif text-[1.9rem] leading-none font-medium text-ink tabular">
        {value !== undefined ? value : loading ? <Skeleton className="h-7 w-20" /> : (
          <span className="inline-flex items-center gap-1.5 font-sans text-base font-semibold text-pending">
            <TriangleExclamationPoint aria-hidden className="size-4" /> unknown
          </span>
        )}
      </p>
      <p className="mt-2 text-sm leading-snug text-ink-muted">{children}</p>
    </div>
  );
}

/** Five live figures read from the chain, right under the headline. Unknown is never shown as 0. */
export function ProofStrip({ data }: { data: LedgerData }) {
  const now = useNow(5_000);
  const [busy, setBusy] = useState(false);
  const { campaign, counts, status, executions } = data;
  const refusals = counts.stoppedAt1 !== undefined && counts.stoppedAt2 !== undefined && counts.chainOrContract !== undefined ? counts.stoppedAt1 + counts.stoppedAt2 + counts.chainOrContract : undefined;
  const byChain = counts.stoppedAt2 !== undefined && counts.chainOrContract !== undefined ? counts.stoppedAt2 + counts.chainOrContract : undefined;
  const at = (n?: number) => (n === undefined ? undefined : `${counts.lowerBound ? "≥ " : ""}${n}`);
  return (
    <section aria-labelledby="proof-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="proof-title" className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink-muted">
          Live from the chain
        </h2>
        <p className="flex items-center gap-2 text-xs text-ink-muted">
          Read from QoreChain testnet{data.updatedAt ? ` · updated ${timeAgo(data.updatedAt, now)}` : ""}
          <button
            type="button"
            onClick={async () => (setBusy(true), await data.refresh().finally(() => setBusy(false)))}
            className="inline-flex size-8 items-center justify-center rounded-full border border-hairline bg-surface text-ink hover:border-ink"
            aria-label="Read the chain again"
          >
            <RefreshCw aria-hidden className={`size-3.5 ${busy ? "motion-safe:animate-spin" : ""}`} />
          </button>
        </p>
      </div>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-hairline bg-hairline shadow-[var(--shadow-card)] lg:grid-cols-5">
        <Figure value={qorFromWei(campaign.totalPaid)} loading={!campaign.loaded}>paid in grants, by the contract's own total</Figure>
        <Figure value={at(counts.paidCount)} loading={executions.isLoading}>households paid, once each</Figure>
        <Figure value={at(refusals)} loading={!data.events.data && !data.events.error}>
          refusals recorded{byChain !== undefined ? `, ${byChain} by the chain` : ""}
        </Figure>
        <Figure value={qorFromWei(campaign.exceptionsPaid)} loading={!campaign.loaded}>in exceptions the NGO approved</Figure>
        <div className="col-span-2 bg-surface px-5 py-5 lg:col-span-1">
          <p className="mb-2 text-sm font-semibold text-ink">Today's cap</p>
          <CapBar paidTodayWei={executions.data ? paidTodayWei(executions.data.items, now) : undefined} dailyUqor={status.data?.rule?.dailyUqor} perTxUqor={status.data?.rule?.perTxUqor} payerUqor={status.data?.payerBalanceUqor} />
        </div>
      </div>
    </section>
  );
}
