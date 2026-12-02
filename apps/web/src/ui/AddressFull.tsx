import { ExternalLink } from "lucide-react";

import { addressLink } from "../chain/rest.js";
import { groupedAddress } from "./format.js";

/** A full 0x address in groups of four, so people can compare it character by character. */
export function AddressFull({ address, link = true }: { address: string; link?: boolean }) {
  const text = <code className="font-mono text-[13px] leading-relaxed break-all text-ink">{groupedAddress(address)}</code>;
  return link ? (
    <a href={addressLink(address)} target="_blank" rel="noreferrer" className="inline-flex items-start gap-1 underline decoration-control underline-offset-4 hover:decoration-ink">
      {text}
      <ExternalLink aria-hidden className="mt-1 size-3.5 shrink-0" />
      <span className="sr-only">(opens the explorer)</span>
    </a>
  ) : (
    text
  );
}
