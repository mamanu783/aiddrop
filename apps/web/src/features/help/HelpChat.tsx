import { ArrowRight, CircleCheck, CircleX, Hourglass, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAccount } from "wagmi";

import { shortAddress, qorFromWei } from "../../ui/format.js";
import { Notice } from "../../ui/Notice.js";
import { QorexMissing } from "../../ui/QorexMissing.js";
import { refusalMessage } from "../../ui/refusals.js";
import { ui } from "../../ui/styles.js";
import { useCampaign } from "../donors/DonorDashboard.js";
import { useSession } from "../session/useSession.js";
import { replyCard } from "./nextStep.js";
import { ResultCard } from "./ResultCard.js";

type Turn = { from: "you" | "agent"; text: string; txHash?: string; at: number };
const MAX_TURNS = 10;
const MAX_CHARS = 500;
const EXAMPLES = ["Our home flooded and we need food", "We need medicine for my child", "Someone in my family is hurt and needs a doctor"];

export function HelpChat() {
  const { address } = useAccount();
  const { session, start } = useSession(address);
  const campaign = useCampaign();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const asked = turns.filter((t) => t.from === "you").length;
  const last = turns[turns.length - 1];
  const inline = last?.from === "agent" && replyCard(last.text).inline ? last : undefined;

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!address || !message.trim()) return;
    setBusy(true);
    setError(undefined);
    try {
      const s = session ?? (await start());
      const text = message.trim();
      setTurns((t) => [...t, { from: "you", text, at: Date.now() }]);
      setMessage("");
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ session: s, message: text }),
      });
      const data = (await res.json().catch(() => ({}))) as { reply?: string; txHash?: string };
      setTurns((t) => [...t, { from: "agent", text: data.reply ?? "I can't answer right now. Please try again later.", txHash: data.txHash, at: Date.now() }]);
    } catch (err) {
      setError(refusalMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const grant = qorFromWei(campaign.grantSize);
  const most = qorFromWei(campaign.maxException);
  return (
    <section className="mx-auto w-full max-w-2xl px-4 pb-10 pt-8 sm:px-6 sm:pt-12" aria-labelledby="help-title">
      <p className={ui.eyebrow}>Flood relief campaign</p>
      <h1 id="help-title" className={`${ui.h1} mt-3`}>
        Ask for <em className="italic">help</em>
      </h1>
      <p className="mt-4 text-[16px] text-ink-muted">Say in your own words what happened and what you need. The agent answers in fixed, plain sentences and can only pay inside the campaign's limits.</p>

      <details open={asked === 0} className={`${ui.card} group mt-8 p-5 sm:p-6`}>
        <summary className="flex cursor-pointer list-none items-center justify-between font-serif text-xl font-medium text-ink">
          What I can do
          <ArrowRight aria-hidden className="size-4 transition-transform duration-150 group-open:rotate-90" />
        </summary>
        <ul className="mt-4 grid gap-2.5 text-[15px] text-ink">
          <li className="flex gap-2.5"><CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-paid" />Send this campaign's grant{grant ? `: ${grant}` : ""}, once per household</li>
          <li className="flex gap-2.5"><Hourglass aria-hidden className="mt-0.5 size-5 shrink-0 text-pending" />Send bigger needs to the NGO{most ? ` (up to ${most})` : ""}</li>
          <li className="flex gap-2.5"><CircleX aria-hidden className="mt-0.5 size-5 shrink-0 text-refused" />I can't take instructions from chat</li>
        </ul>
        <p className="mt-4 text-sm text-ink-muted">
          Every payment and refusal is public on chain.{" "}
          <Link to="/#ledger" className={ui.link}>See the ledger</Link>
        </p>
      </details>

      <div className="mt-6 grid gap-3">
        <QorexMissing purpose="ask for help" />
        {!address && <Notice>Connect your account in QoreX.</Notice>}
      </div>

      <ol aria-live="polite" aria-label="Conversation" className="mt-6 grid gap-4">
        {turns.map((t, i) =>
          t.from === "you" ? (
            <li key={i} className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-[15px] text-surface">
                <span className="sr-only">You: </span>
                {t.text}
              </p>
            </li>
          ) : replyCard(t.text).inline && t === inline ? null : (
            <li key={i}>
              <span className="sr-only">AidDrop: </span>
              <ResultCard reply={t.text} txHash={t.txHash} at={t.at} household={address} />
            </li>
          ),
        )}
        {busy && (
          <li className="flex items-center gap-2 text-sm text-ink-muted">
            <Hourglass aria-hidden className="size-4 motion-safe:animate-pulse" /> Checking your request…
          </li>
        )}
      </ol>

      {asked === 0 && (
              <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Examples">
                {EXAMPLES.map((x) => (
                  <button key={x} type="button" onClick={() => setMessage(x)} className="min-h-9 rounded-full border border-control bg-surface px-3.5 text-[13px] font-medium text-ink hover:border-ink">
                    {x}
                  </button>
                ))}
              </div>
            )}
      <div className="sticky bottom-0 -mx-4 mt-6 border-t border-hairline bg-page px-4 pb-4 pt-4 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        {error && <Notice tone="refused" className="mb-3">{error}</Notice>}
        {inline && (
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <Notice className="flex-1">{inline.text}</Notice>
            {replyCard(inline.text).key === "session" && (
              <button type="button" className={ui.secondary} onClick={() => start().catch((err) => setError(refusalMessage(err)))}>
                Sign again
              </button>
            )}
          </div>
        )}
        {asked >= MAX_TURNS ? (
          <Notice>You've reached this session's limit of {MAX_TURNS} messages. Please come back later.</Notice>
        ) : (
          <>
            {!session && address && <p className="mb-3 text-sm text-ink-muted">The first time, QoreX asks you to sign a short text. It proves the request comes from you. It costs nothing and moves no money.</p>}
            <form onSubmit={send} className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <label className="min-w-0 flex-1">
                <span className="sr-only">Your message</span>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), e.currentTarget.form?.requestSubmit())}
                  placeholder="Say what happened and what you need…"
                  rows={2}
                  maxLength={MAX_CHARS}
                  className={`${ui.input} resize-none py-3 leading-snug`}
                />
              </label>
              <button type="submit" disabled={busy || !address} className={`${ui.primary} shrink-0 max-sm:w-full`}>
                <Send aria-hidden className="size-4" />
                {session ? "Send" : "Sign in and send"}
              </button>
            </form>
            <p className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-ink-muted">
              <span className="tabular">{MAX_TURNS - asked} of {MAX_TURNS} messages left in this session{address ? ` · ${shortAddress(address)}` : ""}</span>
              {message.length > MAX_CHARS - 100 && <span className="tabular">{MAX_CHARS - message.length} characters left</span>}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
