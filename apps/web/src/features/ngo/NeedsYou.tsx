import { Hourglass, TriangleExclamationPoint } from "lucide-react";

import { AddressShort } from "../../ui/AddressShort.js";
import { qorFromWei } from "../../ui/format.js";
import { ui } from "../../ui/styles.js";
import type { Request } from "./ReviewSheet.js";

export interface OpenRequest extends Request {
  registeredBy?: string;
  grantPaid?: boolean;
}

/** The NGO's inbox: open exception requests first, then anything near trouble. */
export function NeedsYou({ requests, warnings, reserve, maxException, onReview, unknown }: { requests: OpenRequest[]; warnings: string[]; reserve?: bigint; maxException?: bigint; onReview: (r: OpenRequest) => void; unknown: boolean }) {
  const count = requests.length + warnings.length;
  return (
    <section aria-labelledby="needs-title">
      <h2 id="needs-title" className={ui.h3}>
        Needs you <span className="tabular text-ink-muted">({unknown ? "unknown" : count})</span>
      </h2>
      <ul className="mt-4 grid gap-3">
        {requests.map((r, i) => (
          <li key={r.id} className="rounded-[var(--radius-card)] border border-pending/40 bg-pending-soft p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-semibold text-ink">
                  <Hourglass aria-hidden className="size-5 text-pending" />
                  <span className="sr-only">Waiting: </span>
                  Request #{r.id} · <span className="tabular">{qorFromWei(r.amount)}</span> · <AddressShort address={r.household} />
                </p>
                <p className="mt-1.5 text-sm text-ink-muted">
                  {r.registeredBy ? <>Registered by <AddressShort address={r.registeredBy} /> · </> : null}
                  {r.grantPaid === undefined ? "grant: unknown" : r.grantPaid ? "grant paid" : "grant not paid yet"}
                  {maxException !== undefined ? ` · limit ${qorFromWei(maxException)}` : ""}
                </p>
                <p className="mt-1 text-sm text-ink-muted tabular">
                  Reserve {qorFromWei(reserve) ?? "…"} → {reserve === undefined ? "…" : reserve < r.amount ? "not enough" : qorFromWei(reserve - r.amount)} after approval
                </p>
              </div>
              <button type="button" className={i === 0 ? ui.primary : ui.secondary} onClick={() => onReview(r)}>
                Review and sign
              </button>
            </div>
          </li>
        ))}
        {warnings.map((w) => (
          <li key={w} className="flex items-start gap-3 rounded-[var(--radius-card)] border border-pending/40 bg-surface p-4 text-[15px] text-ink">
            <TriangleExclamationPoint aria-hidden className="mt-0.5 size-5 shrink-0 text-pending" />
            <span>
              <span className="sr-only">Warning: </span>
              {w}
            </span>
          </li>
        ))}
        {count === 0 && !unknown && <li className="rounded-[var(--radius-card)] border border-hairline bg-surface p-5 text-[15px] text-ink-muted">No open requests. New ones appear here as soon as the agent records them.</li>}
        {unknown && <li className="rounded-[var(--radius-card)] border border-hairline bg-surface p-5 text-[15px] text-ink-muted">The lists below couldn't be read from the chain right now; they are unknown, not empty.</li>}
      </ul>
    </section>
  );
}
