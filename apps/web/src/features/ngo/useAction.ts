import { useState } from "react";

import { refusalMessage } from "../../ui/refusals.js";

export type Status = { tone: "info" | "ok" | "refused"; text: string; hash?: string; source: string; step: number };

/**
 * Runs one NGO action at a time. Each status line names the action that caused it, so the page can show
 * it next to that action's button; `step` counts the progress messages, for the stepper.
 */
export function useAction() {
  const [status, setStatus] = useState<Status>();
  const [busy, setBusy] = useState(false);
  async function run(source: string, steps: (say: (text: string) => void) => Promise<{ text: string; hash?: string }>, endTime?: bigint) {
    setBusy(true);
    let step = -1;
    try {
      const done = await steps((text) => setStatus({ tone: "info", text, source, step: ++step }));
      setStatus({ tone: "ok", ...done, source, step: 99 });
    } catch (err) {
      setStatus({ tone: "refused", text: err instanceof Error && err.name === "ApiRefusal" ? err.message : refusalMessage(err, { endTime }), source, step: Math.max(step, 0) });
    } finally {
      setBusy(false);
    }
  }
  return { status, busy, run, clear: () => setStatus(undefined) };
}

export async function postJson(path: string, body: unknown): Promise<{ text: string; hash?: string }> {
  const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body, (_k, v) => (typeof v === "bigint" ? v.toString() : v)) });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; reply?: string; txHash?: string };
  if (!res.ok || !data.ok) throw Object.assign(new Error(data.reply ?? "The agent couldn't relay this. Please try again."), { name: "ApiRefusal" });
  return { text: data.reply ?? "Done.", hash: data.txHash };
}
