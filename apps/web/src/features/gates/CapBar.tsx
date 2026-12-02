import { formatEther } from "viem";

const fmt = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 2 });

/**
 * Today's cap as a bullet graph: the scale is the rule's daily limit, the bar is what was paid since
 * 00:00 UTC (summed from the chain's transaction index), ticks mark each payment's limit, and a marker
 * shows the payer account's balance when it's lower than the cap.
 */
export function CapBar({ paidTodayWei, dailyUqor, perTxUqor, payerUqor }: { paidTodayWei?: bigint; dailyUqor?: string; perTxUqor?: string; payerUqor?: string }) {
  const paid = paidTodayWei === undefined ? undefined : Number(formatEther(paidTodayWei));
  const daily = dailyUqor ? Number(dailyUqor) / 1e6 : undefined;
  const perTx = perTxUqor ? Number(perTxUqor) / 1e6 : undefined;
  const payer = payerUqor ? Number(payerUqor) / 1e6 : undefined;
  if (daily === undefined || daily <= 0) {
    return (
      <p className="text-xs text-ink-muted">
        Today: {paid === undefined ? "unknown" : `${fmt(paid)} QOR`} paid since 00:00 UTC. The daily cap can't be read right now.
      </p>
    );
  }
  const pct = (v: number) => `${Math.min(100, Math.max(0, (v / daily) * 100))}%`;
  const ticks = perTx && perTx > 0 && daily / perTx <= 40 ? Array.from({ length: Math.floor(daily / perTx) - 1 }, (_, i) => (i + 1) * perTx) : [];
  const floatBelow = payer !== undefined && payer < daily;
  const label = `Paid today: ${paid === undefined ? "unknown" : `${fmt(paid)} QOR`} of the ${fmt(daily)} QOR daily cap${floatBelow ? `; the payer account holds ${fmt(payer!)} QOR` : ""}.`;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
        <span className="font-semibold text-ink tabular">
          {paid === undefined ? "unknown" : fmt(paid)} / {fmt(daily)} QOR today
        </span>
        <span className="text-ink-muted">resets 00:00 UTC</span>
      </div>
      <div role="img" aria-label={label} className="relative h-3 rounded-full border border-control bg-sunken">
        {paid !== undefined && <div className="absolute inset-y-0 left-0 rounded-full bg-paid-fill" style={{ width: pct(paid) }} />}
        {ticks.map((t) => (
          <span key={t} aria-hidden className="absolute inset-y-0 w-px bg-control/60" style={{ left: pct(t) }} />
        ))}
        {floatBelow && <span aria-hidden className="absolute -inset-y-1 w-[3px] rounded bg-ink" style={{ left: pct(payer!) }} />}
      </div>
      <p className="mt-1.5 text-[11px] leading-snug text-ink-muted">
        Counted from the chain's transaction index{floatBelow ? <> · <span className="font-semibold text-ink">▍</span> payer float {fmt(payer!)} QOR</> : null}
      </p>
    </div>
  );
}
