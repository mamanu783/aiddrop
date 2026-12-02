import type { Address } from "viem";

import { CAMPAIGN_ADDRESS } from "../../chain/generated/contracts.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { Dialog } from "../../ui/Dialog.js";
import { qorFromWei } from "../../ui/format.js";
import { Stepper, type StepState } from "../../ui/Stepper.js";
import { ui } from "../../ui/styles.js";
import { exceptionText } from "./exceptionText.js";
import { StatusLine } from "./StatusLine.js";
import type { Status } from "./useAction.js";

export interface Request {
  id: string;
  household: Address;
  amount: bigint;
}

const STEPS = ["Sign in QoreX", "The agent relays it", "The campaign checks your ML-DSA signature", "Paid from the reserve"];

/** The NGO's review before signing an exception: who, how much, the reserve before and after, and the exact text. */
export function ReviewSheet({ request, reserve, onClose, onSign, status, busy, disabled }: { request?: Request; reserve?: bigint; onClose: () => void; onSign: (r: Request) => void; status?: Status; busy: boolean; disabled: boolean }) {
  const mine = status && request && status.source === `approve-${request.id}` ? status : undefined;
  const after = request && reserve !== undefined ? reserve - request.amount : undefined;
  const text = request ? exceptionText(CAMPAIGN_ADDRESS, request.household, request.amount, 0n, 0n).split("|").slice(0, -2).join("|") + "|<nonce>|<expiry>" : "";
  const state = (i: number): StepState => (!mine ? "todo" : mine.tone === "ok" ? "done" : i < mine.step ? "done" : i === mine.step ? (mine.tone === "refused" ? "failed" : "now") : "todo");
  return (
    <Dialog open={Boolean(request)} onOpenChange={(o) => !o && onClose()} title="Approve an exception" wide>
      {request && (
        <div className="grid gap-5 text-[15px] text-ink">
          <div>
            <p>
              Pay <strong className="tabular">{qorFromWei(request.amount)}</strong> from the reserve to
            </p>
            <p className="mt-1">
              <AddressFull address={request.household} />
            </p>
          </div>
          <p className="text-ink-muted">
            Reserve now <span className="tabular text-ink">{qorFromWei(reserve) ?? "…"}</span> → after <span className={`tabular ${after !== undefined && after < 0n ? "text-refused" : "text-ink"}`}>{after === undefined ? "…" : after < 0n ? "not enough" : qorFromWei(after)}</span> · approval valid for 1 hour
          </p>
          <div>
            <p className="text-sm font-semibold">You'll sign this text in QoreX:</p>
            <code className="mt-2 block rounded-xl bg-sunken p-3 font-mono text-[12.5px] leading-relaxed break-all">{text}</code>
            <p className="mt-2 text-sm text-ink-muted">The campaign checks your ML-DSA signature on chain before it pays.</p>
          </div>
          <Stepper label="Approval steps" steps={STEPS.map((label, i) => ({ label, state: state(i) }))} />
          <StatusLine status={mine} source={mine?.source ?? ""} />
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" className={ui.secondary} onClick={onClose}>
              {mine?.tone === "ok" ? "Close" : "Cancel"}
            </button>
            {mine?.tone !== "ok" && (
              <button type="button" className={ui.primary} disabled={busy || disabled} onClick={() => onSign(request)}>
                Sign in QoreX
              </button>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}
