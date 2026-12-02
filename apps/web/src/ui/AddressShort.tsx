import { Check, Copy } from "lucide-react";
import { useState } from "react";

import { shortAddress } from "./format.js";

/** A short address for lists, with a copy button; the full address is in the row's details. */
export function AddressShort({ address, you = false }: { address: string; you?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <code className="font-mono text-[13px] text-ink" title={address}>
        {shortAddress(address)}
      </code>
      {you && <span className="rounded-full bg-gold px-2 py-0.5 text-[11px] font-bold text-ink">You</span>}
      <CopyButton text={address} label="Copy the full address" />
    </span>
  );
}

/** Copies a text and says so for a moment. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
      className="inline-flex size-7 items-center justify-center rounded-md text-ink-muted hover:bg-sunken hover:text-ink"
      aria-label={done ? "Copied" : label}
      title={done ? "Copied" : label}
    >
      {done ? <Check aria-hidden className="size-4 text-paid" /> : <Copy aria-hidden className="size-4" />}
    </button>
  );
}
