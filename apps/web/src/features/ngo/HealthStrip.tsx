import { CircleCheck, TriangleExclamationPoint } from "lucide-react";
import type { ReactNode } from "react";

import { qorFromUqor, qorFromWei, utcDate } from "../../ui/format.js";
import type { AgentStatus } from "../donors/DonorDashboard.js";

/** Below this many uqor the agent account is low on fees (the backend renews its window below 1 QOR). */
export const LOW_FEES_UQOR = 1_000_000n;
const DAY = 86_400;

export interface Health {
  linkDaysLeft?: number;
  warnings: string[];
}

/** Things near trouble, from data the app reads; each rises into "Needs you". */
export function healthWarnings(s: AgentStatus | undefined, c: { grantSize?: bigint; reserve?: bigint; maxException?: bigint }, nowS: number): string[] {
  const w: string[] = [];
  if (s) {
    if (!s.link) w.push("The agent's permission isn't linked: it can't pay. Link it again with the setup tool.");
    else if (Number(s.link.expiryUnix) - nowS < 2 * DAY) w.push(`The agent's permission expires on ${utcDate(Number(s.link.expiryUnix))}. Link it again with the setup tool.`);
    if (s.severalLinks) w.push("The agent key has more than one live link: revoke and link again.");
    if (s.window && !s.window.live) w.push("The agent's own window is closed; the backend opens a new one before it sends.");
    if (c.grantSize !== undefined && s.payerBalanceUqor !== undefined && BigInt(s.payerBalanceUqor) * 10n ** 12n < c.grantSize) w.push(`The payer account holds ${qorFromUqor(s.payerBalanceUqor)}, less than one grant. Fund it so grants can be paid.`);
    if (s.agentBalanceUqor !== undefined && BigInt(s.agentBalanceUqor) < LOW_FEES_UQOR) w.push(`The agent account holds ${qorFromUqor(s.agentBalanceUqor)} for fees. It can't pay, record or relay when this runs out.`);
  }
  if (c.reserve !== undefined && c.maxException !== undefined && c.reserve < c.maxException) w.push(`The exceptions reserve holds ${qorFromWei(c.reserve)}, less than the ${qorFromWei(c.maxException)} an exception may need.`);
  return w;
}

function Item({ label, ok, children }: { label: string; ok?: boolean; children: ReactNode }) {
  return (
    <div className="bg-surface px-4 py-3">
      <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-muted">{label}</dt>
      <dd className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-ink tabular">
        {ok === true && <CircleCheck aria-hidden className="size-4 shrink-0 text-paid" />}
        {ok === false && <TriangleExclamationPoint aria-hidden className="size-4 shrink-0 text-pending" />}
        {children}
      </dd>
    </div>
  );
}

/** The agent's health and the campaign's money at a glance. */
export function HealthStrip({ s, failed, c, nowS }: { s?: AgentStatus; failed: boolean; c: { reserve?: bigint; endTime?: bigint }; nowS: number }) {
  const unknown = failed ? "unknown" : "…";
  const days = s?.link ? Math.floor((Number(s.link.expiryUnix) - nowS) / DAY) : undefined;
  return (
    <section aria-label="Health">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-hairline bg-hairline sm:grid-cols-3 lg:grid-cols-6">
        <Item label="Permission" ok={s ? Boolean(s.link) && (days ?? 0) >= 2 : undefined}>{s ? (s.link ? `until ${utcDate(Number(s.link.expiryUnix))}${days !== undefined ? ` (${days} d)` : ""}` : "not linked") : unknown}</Item>
        <Item label="Agent window" ok={s ? Boolean(s.window?.live) : undefined}>{s ? (s.window ? `${s.window.live ? "open" : "closed"} · ${Number(s.window.remainingBlocks).toLocaleString("en-GB")} blocks` : "none") : unknown}</Item>
        <Item label="Payer float">{s ? qorFromUqor(s.payerBalanceUqor) ?? unknown : unknown}</Item>
        <Item label="Agent fees">{s ? qorFromUqor(s.agentBalanceUqor) ?? unknown : unknown}</Item>
        <Item label="Reserve">{qorFromWei(c.reserve) ?? "…"}</Item>
        <Item label="Ends">{c.endTime ? utcDate(c.endTime) : "…"}</Item>
      </dl>
      {failed && <p className="mt-2 text-xs text-pending">The agent's live status can't be read right now. The rule still applies on chain.</p>}
    </section>
  );
}
