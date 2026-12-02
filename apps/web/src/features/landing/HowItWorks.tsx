import { ArrowRight, HandHeart, Landmark, Search, UserCheck } from "lucide-react";
import { Link } from "react-router-dom";

import { ui } from "../../ui/styles.js";

const STEPS = [
  { Icon: Landmark, title: "The NGO sets the campaign", text: "A fixed grant, an end date, a reserve for bigger needs, and the agent's limits on chain." },
  { Icon: UserCheck, title: "An officer registers a household", text: "After checking it in person, and signs with a post-quantum key (ML-DSA). Only a hash of the ID goes on chain." },
  { Icon: HandHeart, title: "The household asks", text: "In plain words. It's paid the grant once, or told why not, or its bigger need goes to the NGO." },
  { Icon: Search, title: "Anyone checks", text: "Every grant, refusal and approval is public on chain, with no names or ID numbers." },
];

const ROLES = [
  { who: "Households", what: "Ask for help in your own words. One grant per household; bigger needs go to the NGO.", to: "/help", cta: "Ask for help" },
  { who: "Field officers", what: "Register a household you checked in person. Its ID number never leaves your browser.", to: "/officer", cta: "Register a household" },
  { who: "The NGO", what: "Decide bigger needs, watch the agent's health, pause every payment, manage officers.", to: "/ngo", cta: "Open the console" },
  { who: "Donors and judges", what: "Read every grant and refusal, each linked to QoreChain's explorer. No wallet needed.", to: "#ledger", cta: "Read the ledger" },
];

/** How it works in four steps, then one card per role. */
export function HowItWorks() {
  return (
    <>
      <section aria-labelledby="how-title">
        <p className={ui.eyebrow}>How it works</p>
        <h2 id="how-title" className={`${ui.h2} mt-2 max-w-2xl`}>
          Four people, <em className="italic">one public record</em>
        </h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="border-t border-ink pt-4">
              <span className="flex items-center justify-between">
                <span className="font-serif text-3xl font-medium text-ink tabular">{i + 1}</span>
                <s.Icon aria-hidden className="size-5 text-ink" strokeWidth={1.6} />
              </span>
              <h3 className="mt-3 text-base font-bold text-ink">{s.title}</h3>
              <p className="mt-1.5 text-[15px] text-ink-muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>
      <section aria-labelledby="roles-title">
        <h2 id="roles-title" className="sr-only">
          Where to go
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ROLES.map((r) => {
            const inner = (
              <>
                <span className={ui.eyebrow}>{r.who}</span>
                <span className="mt-3 block flex-1 text-[15px] text-ink">{r.what}</span>
                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                  {r.cta}
                  <ArrowRight aria-hidden className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                </span>
              </>
            );
            const cls = `${ui.card} group flex h-full flex-col p-6 transition-colors duration-150 hover:border-ink`;
            return (
              <li key={r.who}>
                {r.to.startsWith("#") ? (
                  <a href={r.to} className={cls}>
                    {inner}
                  </a>
                ) : (
                  <Link to={r.to} className={cls}>
                    {inner}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
