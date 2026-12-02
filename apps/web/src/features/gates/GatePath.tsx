import { ArrowDown, ArrowRight, CircleCheck, FileCheck, Hourglass, LinkBroken, ListChecks, Lock, MessageSquare, MessageSquareDashed, PenLine, ShieldCheck } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";

import { campaignOver } from "../../ui/refusals.js";
import { qorFromUqor, qorFromWei, shortAddress, timeAgo, utcDate } from "../../ui/format.js";
import { useNow } from "../../ui/useNow.js";
import type { LedgerData } from "../donors/DonorDashboard.js";
import { filterRows, type Filter, type LedgerRow } from "../donors/ledgerRows.js";
import { CapBar } from "./CapBar.js";
import { GateNode, type NodeSpec } from "./GateNode.js";
import { paidTodayWei } from "./gateCounts.js";
import { GateTable } from "./GateTable.js";

const STOP_INDEX = { 1: 2, 2: 3, "2or3": 4 } as const;

function latestLine(row: LedgerRow, now: number): string {
  const when = row.timeMs !== undefined ? ` · ${timeAgo(row.timeMs, now)}` : "";
  const who = row.household ? ` · ${shortAddress(row.household)}` : "";
  const where = row.stoppedAt ? ` · stopped at ${row.stoppedAt === 1 ? "①" : row.stoppedAt === 2 ? "②" : "② or ③"}` : "";
  return `${row.outcome}${row.amountWei !== undefined ? ` ${qorFromWei(row.amountWei)}` : ""} · ${row.reason}${who}${where}${when}`;
}

/** The key visual: where every request goes, which gate stops it, and how many each gate has stopped. */
export function GatePath({ data, variant, filter, onGate }: { data: LedgerData; variant: "compact" | "full"; filter: Filter; onGate: (f: Filter) => void }) {
  const now = useNow();
  const { campaign, counts, status, executions } = data;
  const s = status.data;
  const compact = variant === "compact";
  const latest = data.rows ? filterRows(data.rows, "all")[0] : undefined;
  const ended = campaign.endTime !== undefined && now / 1000 > Number(campaign.endTime);
  const noRule = Boolean(s && (!s.rule || !s.link));
  const pick = (f: Filter) => () => {
    onGate(filter === f ? "all" : f);
    if (filter !== f) document.getElementById("ledger")?.scrollIntoView({ block: "start" });
  };

  // A new event since the last read travels the path once (never on first load, never with reduced motion).
  const [travel, setTravel] = useState<{ id: string; to: number; go: boolean }>();
  const seen = useRef<Set<string>>();
  const [announce, setAnnounce] = useState("");
  useEffect(() => {
    if (!data.rows) return;
    const ids = data.rows.map((r) => r.id);
    if (seen.current && latest && !seen.current.has(latest.id)) {
      const to = latest.stoppedAt ? STOP_INDEX[latest.stoppedAt] : 5;
      setTravel({ id: latest.id, to, go: false });
      requestAnimationFrame(() => requestAnimationFrame(() => setTravel({ id: latest.id, to, go: true })));
      setAnnounce(`New: ${latest.outcome.toLowerCase()}, ${latest.reason}${latest.stoppedAt ? `, stopped at gate ${latest.stoppedAt === "2or3" ? "2 or 3" : latest.stoppedAt}` : ""}.`);
    }
    seen.current = new Set([...(seen.current ?? []), ...ids]);
  }, [data.rows, latest]);

  const limits = s?.rule
    ? [`${s.rule.allowedEvmCalls.length ? "payGrant on this campaign only" : "no calls allowed"}`, `≤ ${qorFromUqor(s.rule.perTxUqor)} a payment`, `≤ ${qorFromUqor(s.rule.dailyUqor)} a UTC day`, s.link ? `until ${utcDate(Number(s.link.expiryUnix))}` : "no live permission"]
    : ["payGrant on this campaign only", "a cap per payment and per day"];

  const nodes: NodeSpec[] = [
    { id: "ask", Icon: MessageSquare, title: "Ask", sub: "signed session", kind: "start", stopped: "none", explain: "A household signs a short session text in QoreX, so the agent knows the request comes from that account. Session checks happen in the backend and aren't recorded on chain.", accessibleName: "Ask: a household's signed session. Not recorded on chain." },
    { id: "model", Icon: MessageSquareDashed, title: "Model proposes", sub: "it can't pay", kind: "model", stopped: "none", explain: "The model returns one decision in a fixed format. Code checks it; the model never holds a key.", accessibleName: "The model proposes a decision. It holds no key and can't pay." },
    {
      id: "g1", Icon: ListChecks, number: "①", title: "AidDrop's checks", sub: "code, before any payment", kind: "code", lines: ["registered?", "paid before?", "open? paused?", "instruction in chat?", campaign.maxException !== undefined ? `exception ≤ ${qorFromWei(campaign.maxException)}?` : "exception limit?"],
      stopped: counts.stoppedAt1, onSelect: pick("gate1"), selected: filter === "gate1",
      explain: "AidDrop's own code checks every proposal against the chain's facts. A refusal for a registered household is recorded on chain with a decision code.",
      accessibleName: `Gate 1, AidDrop's checks: registered, paid before, campaign open, paused, instruction in chat, exception limit. ${counts.stoppedAt1 === undefined ? "Stops unknown." : `Stopped ${counts.stoppedAt1} attempts.`} Show them in the ledger.`,
    },
    {
      id: "g2", Icon: noRule ? LinkBroken : ShieldCheck, number: "②", title: "QoreChain's rule", sub: "on the agent's key", kind: "chain", lines: limits, dim: ended,
      extra: compact ? undefined : status.error ? <p className="text-xs text-pending">The agent's live limits can't be read right now. The rule still applies on chain.</p> : noRule ? <p className="text-xs text-refused">The agent's permission has expired. The NGO needs to renew it.</p> : <CapBar paidTodayWei={executions.data ? paidTodayWei(executions.data.items, now) : undefined} dailyUqor={s?.rule?.dailyUqor} perTxUqor={s?.rule?.perTxUqor} payerUqor={s?.payerBalanceUqor} />,
      stopped: counts.stoppedAt2, lowerBound: counts.lowerBound, onSelect: pick("gate2"), selected: filter === "gate2",
      explain: `QoreChain itself holds a spending rule on the payer account for the agent's key: ${s?.rule ? s.rule.allowedEvmCalls.join(", ") : "payGrant on this campaign only"}. The chain refuses anything else, whatever the model says.`,
      accessibleName: `Gate 2, QoreChain spending rule: ${limits.join(", ")}. ${counts.stoppedAt2 === undefined ? "Stops unknown." : `Stopped ${counts.stoppedAt2} attempts.`} Show them in the ledger.`,
    },
    {
      id: "g3", Icon: campaign.paused ? Lock : FileCheck, number: "③", title: "Campaign contract", sub: "on QoreChain", kind: "chain", lines: ["registered?", "once per household and ID?", "exact amount?", "before the end? not paused?"], dim: Boolean(campaign.paused) || ended,
      stopped: counts.chainOrContract, lowerBound: counts.lowerBound, onSelect: pick("gate3"), selected: filter === "gate3",
      explain: "The contract pays only a registered household, once per household and per ID, the exact grant, before the end date and while payments are open. Its refusals and the rule's can't always be told apart, so they're counted together as \"chain or contract\".",
      accessibleName: `Gate 3, the campaign contract. Refusals here can't be told apart from the rule's: ${counts.chainOrContract ?? "unknown"} chain or contract refusals. Show them in the ledger.`,
    },
    { id: "paid", Icon: CircleCheck, title: "Paid", sub: counts.paidCount === undefined ? "unknown" : `${counts.lowerBound ? "at least " : ""}${counts.paidCount} grant${counts.paidCount === 1 ? "" : "s"}`, kind: "end", lines: [qorFromWei(counts.paidWei) ?? "amount unknown"], stopped: "none", dim: Boolean(campaign.paused) || ended, explain: "The grant arrives in the household's account. Every payment is public on chain, with no names or ID numbers.", accessibleName: `Paid: ${counts.paidCount ?? "unknown"} grants, ${qorFromWei(counts.paidWei) ?? "amount unknown"}.` },
  ];

  const Arrow = compact ? ArrowDown : ArrowRight;
  return (
    <div role="group" aria-labelledby={`gates-${variant}`} className="relative">
      <p id={`gates-${variant}`} className="sr-only">
        Where every request goes
      </p>
      <p aria-live="polite" className="sr-only">
        {announce}
      </p>
      {campaign.paused && <p className="mb-3 flex items-center gap-2 rounded-xl bg-pending-soft px-3 py-2 text-sm text-ink"><Lock aria-hidden className="size-4 text-pending" />Payments are paused by the NGO (ML-DSA signature).</p>}
      {ended && campaign.endTime !== undefined && <p className="mb-3 rounded-xl bg-sunken px-3 py-2 text-sm text-ink">{campaignOver(campaign.endTime)}</p>}
      <ol className={`relative ${compact ? "grid gap-1.5" : "grid gap-1.5 lg:grid-cols-[0.8fr_0.8fr_1.15fr_1.35fr_1.2fr_0.85fr] lg:gap-3"}`}>
        {nodes.map((n, i) => (
          <Fragment key={n.id}>
            <li className="relative">
              <GateNode node={n} compact={compact} />
              {i < nodes.length - 1 && (
                <Arrow aria-hidden className={`mx-auto my-0.5 size-4 text-control ${compact ? "" : "lg:absolute lg:-right-[0.85rem] lg:top-1/2 lg:z-10 lg:my-0 lg:-translate-y-1/2 lg:rotate-0"} ${compact ? "" : "max-lg:rotate-90"}`} />
              )}
            </li>
          </Fragment>
        ))}
        {travel && (
          <span
            aria-hidden
            className={`travel-dot pointer-events-none absolute z-20 size-3 rounded-full ring-2 ring-surface transition-[top,left] duration-700 ease-out ${latest?.stoppedAt ? "bg-refused" : "bg-paid-fill"} ${compact ? "left-1 top-[var(--p)]" : "max-lg:left-1 max-lg:top-[var(--p)] lg:-top-1.5 lg:left-[var(--p)]"}`}
            style={{ ["--p" as string]: travel.go ? `${((travel.to + 0.5) / nodes.length) * 100}%` : "0%" }}
          />
        )}
      </ol>
      {!compact && (
        <p className="mt-2 text-center text-xs text-ink-muted lg:ml-[50%] lg:w-[33%] lg:border-t lg:border-dashed lg:border-control lg:pt-1.5">
          ② or ③ · chain or contract: <span className="tabular font-semibold text-ink">{counts.chainOrContract ?? "unknown"}</span>
        </p>
      )}
      <div className={`mt-4 rounded-2xl border border-hairline bg-page p-3.5 text-xs text-ink-muted ${compact ? "" : "sm:text-sm"}`}>
        <p className="mb-1 font-bold uppercase tracking-[0.12em] text-[11px]">Bigger needs</p>
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-ink">
          <span>① checks{campaign.maxException !== undefined ? ` (≤ ${qorFromWei(campaign.maxException)})` : ""}</span>→
          <span className="inline-flex items-center gap-1"><Hourglass aria-hidden className="size-3.5 text-pending" />request on chain ({counts.exceptionsRequested ?? "unknown"})</span>→
          <span className="inline-flex items-center gap-1"><PenLine aria-hidden className="size-3.5" />NGO signs (ML-DSA)</span>→<span>③ checks the signature</span>→
          <span className="inline-flex items-center gap-1 font-semibold text-paid"><CircleCheck aria-hidden className="size-3.5" />paid from reserve ({counts.exceptionsPaid ?? "unknown"}{counts.exceptionsPaidWei !== undefined ? ` · ${qorFromWei(counts.exceptionsPaidWei)}` : ""})</span>
        </p>
      </div>
      <p className="mt-3 text-sm text-ink">
        <span className="font-semibold">Latest: </span>
        {latest ? (
          <a href="#ledger" className="underline decoration-control underline-offset-4 hover:decoration-ink">{latestLine(latest, now)}</a>
        ) : data.rows ? (
          <span className="text-ink-muted">No requests yet. The first one will appear here seconds after it's made.</span>
        ) : data.events.error ? (
          <span className="text-ink-muted">Can't reach QoreChain right now. This is how payments work; live counts will return when the chain answers.</span>
        ) : (
          <span className="text-ink-muted">Reading the campaign from QoreChain…</span>
        )}
      </p>
      {!compact && <GateTable counts={counts} limits={limits} />}
    </div>
  );
}
