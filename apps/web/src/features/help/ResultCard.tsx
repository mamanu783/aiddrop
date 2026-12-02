import { ExternalLink, ShieldCheck } from "lucide-react";

import { txLink } from "../../chain/rest.js";
import { CopyButton } from "../../ui/AddressShort.js";
import { groupedAddress, utcDateTime } from "../../ui/format.js";
import { TONES } from "../../ui/Notice.js";
import { replyCard } from "./nextStep.js";

/** The agent's reply as a result card: the fixed reply first, then one fixed next-step line. */
export function ResultCard({ reply, txHash, at, household }: { reply: string; txHash?: string; at: number; household?: string }) {
  const card = replyCard(reply);
  const tone = TONES[card.tone];
  const Icon = card.shield ? ShieldCheck : tone.Icon;
  const border = { info: "border-hairline", ok: "border-paid/40", pending: "border-pending/40", warning: "border-pending/40", refused: "border-refused/40" }[card.tone];
  return (
    <div className={`animate-fade-in max-w-[34rem] rounded-2xl border bg-surface p-4 shadow-[var(--shadow-card)] ${border}`}>
      <div className="flex items-start gap-3">
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${tone.box.split(" ")[0]}`}>
          <Icon aria-hidden className={`size-5 ${tone.text}`} strokeWidth={1.9} />
        </span>
        <div className="min-w-0 pt-1">
          <p className="text-[15px] font-semibold leading-snug text-ink">
            <span className="sr-only">{tone.word}: </span>
            {reply}
          </p>
          {card.next && (
            <p className="mt-1.5 text-[15px] text-ink-muted">
              {card.next}
              {card.showAddress && household && (
                <span className="mt-1.5 flex items-center gap-1">
                  <code className="font-mono text-[13px] break-all text-ink">{groupedAddress(household)}</code>
                  <CopyButton text={household} label="Copy your address" />
                </span>
              )}
            </p>
          )}
          <p className="mt-2 flex flex-wrap items-center gap-x-3 text-xs text-ink-muted">
            <span>{utcDateTime(new Date(at))}</span>
            {txHash && (
              <a href={txLink(txHash)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-ink underline underline-offset-4">
                {card.key === "granted" ? "View the payment" : "View the record"} <ExternalLink aria-hidden className="size-3.5" />
              </a>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
