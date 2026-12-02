import { ui } from "../../ui/styles.js";

const STEPS: { text: string; needs: string }[] = [
  { text: "Read the gate path and the ledger on this page. Everything on them is read live from QoreChain testnet.", needs: "nothing" },
  { text: "Open a refusal in the ledger and follow its transaction to QoreChain's explorer.", needs: "nothing" },
  { text: "Install QoreX and use a testnet account imported from MetaMask (QoreX signs EVM transactions only from those).", needs: "QoreX" },
  { text: "Ask for help with that account. An account no officer registered is refused in the chat (\"This account isn't registered for this campaign. A field officer can register you.\"), and that refusal isn't written on chain.", needs: "QoreX" },
  { text: "Have a field officer the NGO added register your address on the Field officer page.", needs: "an officer's registration" },
  { text: "Ask again. A registered household is paid the grant once; the payment appears in the ledger with its transaction.", needs: "a registration and funds in the payer account" },
];

/** The judge's checklist, honest about what each step needs. */
export function TryIt() {
  return (
    <section aria-labelledby="try-title" className="rounded-[var(--radius-panel)] bg-gold p-7 sm:p-10 lg:p-12">
      <div className="grid gap-8 lg:grid-cols-[1fr_1.7fr]">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink">For judges</p>
          <h2 id="try-title" className={`${ui.h2} mt-2`}>
            Try it in <em className="italic">five minutes</em>
          </h2>
          <p className="mt-4 text-[15px] text-ink">Each step says what it needs. The first two need nothing at all; a grant needs an officer to register your account first.</p>
        </div>
        <ol className="grid gap-3">
          {STEPS.map((s, i) => (
            <li key={i} className="flex gap-4 rounded-2xl bg-surface p-4 sm:p-5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-bold text-surface tabular">{i + 1}</span>
              <span className="min-w-0">
                <span className="block text-[15px] text-ink">{s.text}</span>
                <span className="mt-1.5 inline-block rounded-full border border-hairline bg-page px-2.5 py-0.5 text-xs font-semibold text-ink-muted">Needs: {s.needs}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
