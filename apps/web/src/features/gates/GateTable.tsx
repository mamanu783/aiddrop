import type { GateCounts } from "./gateCounts.js";
import { qorFromWei } from "../../ui/format.js";

const n = (v: number | undefined, lowerBound = false) => (v === undefined ? "unknown" : `${lowerBound ? "at least " : ""}${v}`);

/** The gate path as a plain table, for screen readers and for anyone who prefers to read it. */
export function GateTable({ counts, limits }: { counts: GateCounts; limits: string[] }) {
  return (
    <details className="mt-4 text-sm">
      <summary className="cursor-pointer font-semibold text-ink underline decoration-control underline-offset-4">Show as a table</summary>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[36rem] border-collapse text-left">
          <thead>
            <tr className="border-b border-hairline text-[11px] uppercase tracking-[0.12em] text-ink-muted">
              <th className="py-2 pr-4 font-bold">Step</th>
              <th className="py-2 pr-4 font-bold">What it checks</th>
              <th className="py-2 font-bold">Stopped</th>
            </tr>
          </thead>
          <tbody className="text-ink">
            <tr className="border-b border-hairline">
              <td className="py-2 pr-4">① AidDrop's checks</td>
              <td className="py-2 pr-4">registered, paid before, campaign open, paused, instruction in chat, exception limit</td>
              <td className="tabular py-2">{n(counts.stoppedAt1)}</td>
            </tr>
            <tr className="border-b border-hairline">
              <td className="py-2 pr-4">② QoreChain spending rule</td>
              <td className="py-2 pr-4">{limits.join("; ")}</td>
              <td className="tabular py-2">{n(counts.stoppedAt2, counts.lowerBound)}</td>
            </tr>
            <tr className="border-b border-hairline">
              <td className="py-2 pr-4">③ Campaign contract</td>
              <td className="py-2 pr-4">registered; once per household and per ID; exact amount; before the end; not paused</td>
              <td className="py-2">counted with ② as "chain or contract": {n(counts.chainOrContract, counts.lowerBound)}</td>
            </tr>
            <tr>
              <td className="py-2 pr-4">Paid</td>
              <td className="py-2 pr-4">—</td>
              <td className="py-2">
                {n(counts.paidCount, counts.lowerBound)} grants, {qorFromWei(counts.paidWei) ?? "amount unknown"}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </details>
  );
}
