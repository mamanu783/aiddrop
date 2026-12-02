import { formatEther } from "viem";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");

/** "5 QOR" from wei, or undefined when unknown. */
export const qorFromWei = (wei?: bigint) => (wei === undefined ? undefined : `${Number(formatEther(wei)).toLocaleString("en-GB", { maximumFractionDigits: 6 })} QOR`);

/** "5 QOR" from a uqor string (the chain's native unit, 10^6 per QOR), or undefined when unknown. */
export const qorFromUqor = (uqor?: string | null) =>
  uqor === undefined || uqor === null ? undefined : `${(Number(uqor) / 1e6).toLocaleString("en-GB", { maximumFractionDigits: 2 })} QOR`;

/** "31 Dec 2026, 23:59 UTC". */
export function utcDateTime(when: Date | number | bigint): string {
  const d = when instanceof Date ? when : new Date(Number(when) * 1000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

/** "31 Dec 2026". */
export function utcDate(when: Date | number | bigint): string {
  const d = when instanceof Date ? when : new Date(Number(when) * 1000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "just now", "12 s ago", "5 min ago", "3 h ago", "4 days ago". */
export function timeAgo(thenMs: number, nowMs: number): string {
  const s = Math.max(0, Math.round((nowMs - thenMs) / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s} s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.floor(h / 24)} days ago`;
}

/** "0x8A84…e021": enough to tell rows apart; the full form is one tap away. */
export const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;

/** "0x 8A84 20d1 …": the full address in groups of four, for comparing character by character. */
export const groupedAddress = (address: string) => `0x ${address.slice(2).match(/.{1,4}/g)?.join(" ") ?? ""}`;
