import { useState, type FormEvent } from "react";
import { useAccount } from "wagmi";

import { txLink } from "../../chain/rest.js";
import { Notice } from "../../ui/Notice.js";
import { refusalMessage } from "../../ui/refusals.js";
import { useSession } from "../session/useSession.js";

type Turn = { from: "you" | "agent"; text: string; txHash?: string };
const MAX_TURNS = 10;

export function HelpChat() {
  const { address } = useAccount();
  const { session, start } = useSession(address);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const asked = turns.filter((t) => t.from === "you").length;

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!address || !message.trim()) return;
    setBusy(true);
    setError(undefined);
    try {
      const s = session ?? (await start());
      const text = message.trim();
      setTurns((t) => [...t, { from: "you", text }]);
      setMessage("");
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ session: s, message: text }),
      });
      const data = (await res.json().catch(() => ({}))) as { reply?: string; txHash?: string };
      setTurns((t) => [...t, { from: "agent", text: data.reply ?? "I can't answer right now. Please try again later.", txHash: data.txHash }]);
    } catch (err) {
      setError(refusalMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h1>Ask for help</h1>
      <p>
        Connect the household's account in QoreX and say what you need. The first time, QoreX asks you to sign a short session
        text so the agent knows the request comes from you. The agent can pay this campaign's grant once per household; larger
        needs go to the NGO.
      </p>
      {!address && <Notice>Connect your account in QoreX.</Notice>}
      <div aria-live="polite" style={{ display: "grid", gap: "0.5rem", margin: "1rem 0" }}>
        {turns.map((t, i) => (
          <div key={i} style={{ justifySelf: t.from === "you" ? "end" : "start", background: t.from === "you" ? "#eef4ff" : "#f4f4f4", borderRadius: 10, padding: "0.5rem 0.8rem", maxWidth: "80%" }}>
            {t.text}{" "}
            {t.txHash && (
              <a href={txLink(t.txHash)} target="_blank" rel="noreferrer">
                View the payment
              </a>
            )}
          </div>
        ))}
      </div>
      {error && <Notice tone="refused">{error}</Notice>}
      {asked >= MAX_TURNS ? (
        <Notice>You've reached this session's limit of {MAX_TURNS} messages. Please come back later.</Notice>
      ) : (
        <form onSubmit={send} style={{ display: "flex", gap: "0.5rem" }}>
          <input value={message} onChange={(e) => setMessage(e.target.value)} placeholder="For example: our home flooded and we need food" style={{ flex: 1 }} maxLength={500} />
          <button type="submit" disabled={busy || !address}>
            {busy ? "…" : session ? "Send" : "Sign in and send"}
          </button>
        </form>
      )}
    </section>
  );
}
