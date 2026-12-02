import { Lock, TriangleExclamationPoint } from "lucide-react";
import type { ReactNode } from "react";

import { AddressShort } from "../../ui/AddressShort.js";
import { qorFromUqor, qorFromWei, utcDate } from "../../ui/format.js";
import { ui } from "../../ui/styles.js";
import type { LedgerData } from "../donors/DonorDashboard.js";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-t border-hairline py-3.5 first:border-t-0 sm:grid sm:grid-cols-[13rem_1fr] sm:gap-6">
      <dt className="text-sm font-semibold text-ink">{label}</dt>
      <dd className="mt-1 text-[15px] text-ink-muted sm:mt-0">{children}</dd>
    </div>
  );
}

const u = (v?: string | null) => qorFromUqor(v) ?? "unknown";

/** The limits as the chain holds them: the agent's rule (from the status route) and the campaign's own settings. */
export function LimitsPanel({ data }: { data: LedgerData }) {
  const { campaign, status } = data;
  const s = status.data;
  return (
    <section aria-labelledby="limits-title" className="grid gap-8 lg:grid-cols-[1fr_1.6fr]">
      <div>
        <p className={ui.eyebrow}>What the agent can and can't do</p>
        <h2 id="limits-title" className={`${ui.h2} mt-2`}>
          The limits, <em className="italic">as the chain holds them</em>
        </h2>
        <p className="mt-4 max-w-md text-[15px] text-ink-muted">
          These aren't settings in AidDrop's code. QoreChain keeps them on the agent's key and in the campaign contract, and refuses anything outside them, whatever the model says.
        </p>
      </div>
      <div className={`${ui.card} px-6 py-3`}>
        {status.error && (
          <p className="my-3 flex items-start gap-2 rounded-xl bg-pending-soft px-3 py-2.5 text-sm text-ink">
            <TriangleExclamationPoint aria-hidden className="mt-0.5 size-4 shrink-0 text-pending" />
            The agent's live limits can't be read right now. The rule still applies on chain.
          </p>
        )}
        <dl>
          <Fact label="May call">
            <span className="inline-flex items-center gap-1.5 text-ink">
              <Lock aria-hidden className="size-4" />
              {s?.rule ? <code className="font-mono text-[13px]">{s.rule.allowedEvmCalls.join(", ")}</code> : "payGrant"}
            </span>{" "}
            on this campaign only
          </Fact>
          <Fact label="Per payment · per day">
            {s ? (s.rule ? `≤ ${u(s.rule.perTxUqor)} a payment · ≤ ${u(s.rule.dailyUqor)} a UTC day` : "no rule: the agent can't pay") : status.error ? "unknown right now" : "Reading…"}
          </Fact>
          <Fact label="Spends from">
            {s?.payer ? <AddressShort address={s.payer} /> : "the payer account"}{" "}
            {s ? `holds ${u(s.payerBalanceUqor)}: the most a stolen key could move` : ""}
          </Fact>
          <Fact label="Permission expires">
            {s ? (s.link ? utcDate(Number(s.link.expiryUnix)) : "not linked") : status.error ? "unknown right now" : "Reading…"}
            {s?.severalLinks && <span className="mt-1 block text-pending">The agent key has more than one live link: the NGO should revoke and link again.</span>}
          </Fact>
          <Fact label="Agent's own window">
            {s ? (s.window ? `${s.window.live ? "open" : "closed"}: ${Number(s.window.remainingBlocks).toLocaleString("en-GB")} blocks, ${s.window.remainingTxs} transactions left` : "none") : status.error ? "unknown right now" : "Reading…"}
          </Fact>
          <Fact label="The campaign contract">
            grant {qorFromWei(campaign.grantSize) ?? "…"} once per household · exceptions up to {qorFromWei(campaign.maxException) ?? "…"} · reserve {qorFromWei(campaign.reserve) ?? "…"} · ends {campaign.endTime ? utcDate(campaign.endTime) : "…"} · payments {campaign.paused === undefined ? "…" : campaign.paused ? "paused by the NGO" : "open"}
          </Fact>
        </dl>
      </div>
    </section>
  );
}
