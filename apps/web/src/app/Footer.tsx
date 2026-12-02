import { ExternalLink } from "lucide-react";

import { CAMPAIGN_ADDRESS, REGISTRY_ADDRESS } from "../chain/generated/contracts.js";
import { addressLink } from "../chain/rest.js";
import { shortAddress } from "../ui/format.js";

const contract = (name: string, address: string) => (
  <li>
    <a href={addressLink(address)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-ink">
      <span className="font-semibold text-ink">{name}</span>
      <code className="font-mono text-[13px]">{shortAddress(address)}</code>
      <ExternalLink aria-hidden className="size-3.5" />
      <span className="sr-only">(opens the explorer)</span>
    </a>
  </li>
);

/** Contracts, what isn't recorded on chain, and the testnet notice. */
export function Footer() {
  return (
    <footer className="mt-16 border-t border-hairline bg-page">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-12 text-sm text-ink-muted sm:px-6 md:grid-cols-[1.3fr_1fr_1fr] lg:px-8">
        <div>
          <p className="font-serif text-2xl font-semibold text-ink">AidDrop</p>
          <p className="mt-3 max-w-sm">Relief cash in minutes: an AI agent sends small grants to verified people within budgets the chain enforces.</p>
          <p className="mt-4 max-w-sm">
            <strong className="text-ink">Demo on QoreChain testnet.</strong> All money here is test QOR and every household is demo data.
          </p>
        </div>
        <div>
          <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink">On chain</h2>
          <ul className="mt-3 grid gap-2">
            {contract("Campaign", CAMPAIGN_ADDRESS)}
            {contract("Registry", REGISTRY_ADDRESS)}
          </ul>
          <p className="mt-3">Network: QoreChain testnet (qorechain-diana, EVM chain 9800).</p>
        </div>
        <div>
          <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink">Not recorded on chain</h2>
          <p className="mt-3">Requests from accounts no officer registered, requests turned away before any check, and refusals past the hourly recording limits. No names or ID numbers are stored anywhere.</p>
        </div>
      </div>
      <div className="border-t border-hairline">
        <p className="mx-auto w-full max-w-6xl px-4 py-5 text-xs text-ink-muted sm:px-6 lg:px-8">MIT licence. Type: Playfair Display, Plus Jakarta Sans and IBM Plex Mono (SIL Open Font License). Icons: Lucide (ISC).</p>
      </div>
    </footer>
  );
}
