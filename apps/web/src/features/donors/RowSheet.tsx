import { ExternalLink } from "lucide-react";
import type { ReactNode } from "react";

import { txLink } from "../../chain/rest.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { CopyButton } from "../../ui/AddressShort.js";
import { Dialog } from "../../ui/Dialog.js";
import { qorFromWei, utcDateTime } from "../../ui/format.js";
import { GateStrip, rowLook } from "./LedgerRow.js";
import type { LedgerRow } from "./ledgerRows.js";

const MEANING: Record<LedgerRow["kind"], string> = {
  paid: "The agent's key paid this campaign's grant to the household. It passed AidDrop's checks, QoreChain's spending rule and the campaign contract.",
  chainRefused: "The agent's key asked QoreChain to pay, and the chain said no. Nothing was paid.",
  refused: "AidDrop's checks refused the request before any payment was tried. The agent recorded the refusal on chain.",
  requested: "The household asked for more than the grant. The request is recorded on chain for the NGO to decide.",
  exceptionPaid: "The NGO approved a bigger need with its ML-DSA signature; the campaign checked the signature on chain and paid from the reserve.",
  paused: "The NGO paused every payment with its ML-DSA signature, checked on chain.",
  resumed: "The NGO opened payments again with its ML-DSA signature, checked on chain.",
  registered: "A field officer registered the household after checking it in person. Only a hash of its ID is on chain.",
  revoked: "The NGO removed the household from the register; it can no longer be paid.",
  officerAdded: "The NGO added a field officer who can register households.",
  officerRemoved: "The NGO removed a field officer.",
};

function Item({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 border-t border-hairline py-3 sm:grid-cols-[9rem_1fr] sm:gap-4">
      <dt className="text-xs font-bold uppercase tracking-[0.12em] text-ink-muted">{term}</dt>
      <dd className="min-w-0 text-sm text-ink">{children}</dd>
    </div>
  );
}

/** Everything about one ledger row, on demand. */
export function RowSheet({ row, onClose }: { row?: LedgerRow; onClose: () => void }) {
  const look = row ? rowLook(row) : undefined;
  return (
    <Dialog open={Boolean(row)} onOpenChange={(o) => !o && onClose()} title={row ? `${row.outcome}${row.amountWei !== undefined ? ` · ${qorFromWei(row.amountWei)}` : ""}` : ""} wide>
      {row && look && (
        <>
          <p className="mb-4 flex items-start gap-2 text-[15px] text-ink">
            <look.Icon aria-hidden className={`mt-0.5 size-5 shrink-0 ${look.color}`} />
            {MEANING[row.kind]}
          </p>
          <dl>
            <Item term="Reason">{row.reason}</Item>
            {row.strip && (
              <Item term="Gates">
                <span className="flex items-center gap-3">
                  <GateStrip strip={row.strip} />
                  <span className="text-ink-muted">① AidDrop's checks · ② QoreChain's rule · ③ campaign contract</span>
                </span>
              </Item>
            )}
            {row.household && (
              <Item term="Household">
                <AddressFull address={row.household} />
              </Item>
            )}
            {row.officer && (
              <Item term="Officer">
                <AddressFull address={row.officer} />
              </Item>
            )}
            {row.txHash && (
              <Item term="Transaction">
                <span className="flex items-start gap-1">
                  <a href={txLink(row.txHash)} target="_blank" rel="noreferrer" className="inline-flex items-start gap-1 font-mono text-[13px] break-all underline decoration-control underline-offset-4 hover:decoration-ink">
                    {row.txHash}
                    <ExternalLink aria-hidden className="mt-1 size-3.5 shrink-0" />
                  </a>
                  <CopyButton text={row.txHash} label="Copy the transaction hash" />
                </span>
              </Item>
            )}
            {row.recordedTx && (
              <Item term="Agent's record">
                <a href={txLink(row.recordedTx)} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                  The agent recorded this refusal on chain ↗
                </a>
              </Item>
            )}
            <Item term="When">
              {row.timeMs !== undefined ? utcDateTime(new Date(row.timeMs)) : "time not read"}
              {row.block !== undefined && <span className="text-ink-muted"> · block {row.block.toLocaleString("en-GB")}</span>}
            </Item>
            {row.code !== undefined && (
              <Item term="Decision code">
                {row.code}
              </Item>
            )}
            {row.decisionHash && (
              <Item term="Decision hash">
                <code className="font-mono text-[13px] break-all">{row.decisionHash}</code>
                <span className="mt-1 block text-ink-muted">A hash of the agent's decision, so the record can be checked without publishing the message.</span>
              </Item>
            )}
            {row.rawReason && (
              <Item term="Chain's reason">
                <code className="font-mono text-[13px] break-all">{row.rawReason}</code>
              </Item>
            )}
          </dl>
        </>
      )}
    </Dialog>
  );
}
