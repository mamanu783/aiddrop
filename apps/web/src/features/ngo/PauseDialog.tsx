import { useState } from "react";

import { ConfirmDialog } from "../../ui/ConfirmDialog.js";
import { StatusLine } from "./StatusLine.js";
import type { Status } from "./useAction.js";

/** Pause or resume every payment, saying what stops and what doesn't; sending from QoreX is the default. */
export function PauseDialog({ open, onOpenChange, paused, onConfirm, status, busy }: { open: boolean; onOpenChange: (o: boolean) => void; paused: boolean; onConfirm: (viaAgent: boolean) => void; status?: Status; busy: boolean }) {
  const [viaAgent, setViaAgent] = useState(false);
  const pausing = !paused;
  return (
    <ConfirmDialog open={open} onOpenChange={onOpenChange} title={pausing ? "Pause all payments?" : "Open payments again?"} confirm={pausing ? "Sign and pause" : "Sign and resume"} danger={pausing} busy={busy} onConfirm={() => onConfirm(viaAgent)}>
      {pausing ? (
        <>
          <p>The agent won't be able to pay grants or exceptions until you resume.</p>
          <p>Reading the ledger and registering households keep working.</p>
        </>
      ) : (
        <p>The agent will be able to pay grants and exceptions again, inside the same limits.</p>
      )}
      <p className="text-ink-muted">You'll sign a {pausing ? "pause" : "resume"} text in QoreX; the campaign checks it on chain.</p>
      <fieldset className="mt-1 grid gap-2">
        <legend className="sr-only">How to send it</legend>
        <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-control p-3 has-[:checked]:border-ink">
          <input type="radio" name="via" checked={!viaAgent} onChange={() => setViaAgent(false)} className="mt-1 accent-ink" />
          <span>
            <span className="font-semibold">Send it from QoreX yourself</span> <span className="text-ink-muted">(recommended: it doesn't depend on AidDrop's backend)</span>
          </span>
        </label>
        <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-control p-3 has-[:checked]:border-ink">
          <input type="radio" name="via" checked={viaAgent} onChange={() => setViaAgent(true)} className="mt-1 accent-ink" />
          <span>
            <span className="font-semibold">Hand it to the agent to relay</span>
          </span>
        </label>
      </fieldset>
      <StatusLine status={status} source="pause" />
    </ConfirmDialog>
  );
}
