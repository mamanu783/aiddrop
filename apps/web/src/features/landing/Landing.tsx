import { ArrowDown } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import { Notice } from "../../ui/Notice.js";
import { ui } from "../../ui/styles.js";
import { useLedgerData } from "../donors/DonorDashboard.js";
import { Ledger } from "../donors/Ledger.js";
import type { Filter } from "../donors/ledgerRows.js";
import { GatePath } from "../gates/GatePath.js";
import { HowItWorks } from "./HowItWorks.js";
import { LimitsPanel } from "./LimitsPanel.js";
import { ProofStrip } from "./ProofStrip.js";
import { TryIt } from "./TryIt.js";

/** The public page: what AidDrop is, the proof from the chain, and the full ledger. No wallet needed. */
export function Landing({ notFound = false }: { notFound?: boolean }) {
  const data = useLedgerData();
  const [filter, setFilter] = useState<Filter>("all");
  return (
    <div className="grid gap-16 pb-8 sm:gap-24">
      <section className={`${ui.section} grid gap-10 pt-8 sm:pt-12 lg:grid-cols-[1.05fr_1fr] lg:gap-14`} aria-labelledby="hero-title">
        <div className="lg:pt-6">
          {notFound && <Notice className="mb-6">That page doesn't exist. Here's the campaign.</Notice>}
          <p className={ui.eyebrow}>Flood relief campaign · live on QoreChain testnet</p>
          <h1 id="hero-title" className="mt-4 font-serif text-[2.1rem] leading-[1.08] font-medium tracking-tight text-ink sm:text-5xl lg:text-[3.6rem]">
            Relief cash in minutes, <em className="italic">inside limits the chain enforces.</em>
          </h1>
          <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-ink-muted">
            An AI agent answers people in need and pays a fixed grant to households a field officer checked. The model only proposes: code checks every proposal, and QoreChain caps every payment, whatever the model says.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
            <Link to="/help" className={`${ui.primary} max-sm:w-full`}>
              Ask for help
            </Link>
            <a href="#ledger" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink underline decoration-control underline-offset-4 hover:decoration-ink">
              See the ledger <ArrowDown aria-hidden className="size-4" />
            </a>
          </div>
        </div>
        <div className={`${ui.card} rounded-[var(--radius-panel)] p-5 sm:p-7`}>
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <p className="font-serif text-xl font-medium text-ink">Where every request goes</p>
            <span className="text-xs text-ink-muted">live counts</span>
          </div>
          <GatePath data={data} variant="compact" filter={filter} onGate={setFilter} />
        </div>
      </section>

      <div className={ui.section}>
        <ProofStrip data={data} />
      </div>
      <div className={ui.section}>
        <LimitsPanel data={data} />
      </div>
      <div className={`${ui.section} grid gap-10`}>
        <HowItWorks />
      </div>
      <div className={ui.section}>
        <TryIt />
      </div>
      <div className={`${ui.section} grid gap-12`}>
        <section aria-labelledby="gates-title">
          <p className={ui.eyebrow}>The gate path</p>
          <h2 id="gates-title" className={`${ui.h2} mt-2 max-w-3xl`}>
            Aid that can't be <em className="italic">talked out of the rules</em>
          </h2>
          <p className="mt-3 max-w-2xl text-[15px] text-ink-muted">Choose a gate to see in the ledger the attempts it stopped.</p>
          <div className={`${ui.card} mt-8 rounded-[var(--radius-panel)] p-5 sm:p-8`}>
            <GatePath data={data} variant="full" filter={filter} onGate={setFilter} />
          </div>
        </section>
        <Ledger data={data} filter={filter} setFilter={setFilter} />
      </div>
    </div>
  );
}
