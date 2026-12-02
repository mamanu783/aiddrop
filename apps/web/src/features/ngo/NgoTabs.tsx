import * as Tabs from "@radix-ui/react-tabs";
import { useState } from "react";
import type { Address, Hex } from "viem";

import { AddressShort, CopyButton } from "../../ui/AddressShort.js";
import { ConfirmDialog } from "../../ui/ConfirmDialog.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { qorFromWei } from "../../ui/format.js";
import { ui } from "../../ui/styles.js";
import { newSalt } from "../officer/idHash.js";
import { StatusLine } from "./StatusLine.js";
import type { Status } from "./useAction.js";

export interface Member {
  address: string;
  by?: string;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
type Confirm = { kind: "officer" | "household"; address: Address };
const tab = "min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold text-ink-muted transition-colors hover:text-ink data-[state=active]:bg-ink data-[state=active]:text-surface";

/** Officers, households, the reserve and the salt, one tab each. */
export function NgoTabs(p: { officers: Member[]; households: Member[]; unknown: boolean; guard: boolean; status?: Status; reserve?: bigint; onAddOfficer: (a: string, done: () => void) => void; onRemoveOfficer: (a: Address) => void; onRevoke: (a: Address) => void; onDeposit: (qor: string) => void }) {
  const [officer, setOfficer] = useState("");
  const [depositQor, setDepositQor] = useState("10");
  const [salt, setSalt] = useState<Hex>();
  const [confirm, setConfirm] = useState<Confirm>();
  const count = (n: number) => (p.unknown ? "?" : n);
  const row = "grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-b border-hairline py-3 last:border-b-0 sm:grid-cols-[11rem_1fr_auto]";
  return (
    <section aria-label="Campaign settings">
      <Tabs.Root defaultValue="officers">
        <Tabs.List aria-label="Campaign settings" className="flex gap-1 overflow-x-auto rounded-full border border-hairline bg-surface p-1 sm:inline-flex">
          <Tabs.Trigger value="officers" className={tab}>Officers <span className="tabular opacity-80">{count(p.officers.length)}</span></Tabs.Trigger>
          <Tabs.Trigger value="households" className={tab}>Households <span className="tabular opacity-80">{count(p.households.length)}</span></Tabs.Trigger>
          <Tabs.Trigger value="reserve" className={tab}>Reserve</Tabs.Trigger>
          <Tabs.Trigger value="salt" className={tab}>Salt</Tabs.Trigger>
        </Tabs.List>
        <div className={`${ui.card} mt-4 p-5 sm:p-6`}>
          <Tabs.Content value="officers">
            {p.unknown && <p className="mb-3 text-sm text-pending">The lists below couldn't be read from the chain right now; they are unknown, not empty.</p>}
            <ul>
              {p.officers.map((o) => (
                <li key={o.address} className={row}>
                  <AddressShort address={o.address} />
                  <span className="text-sm text-ink-muted max-sm:order-last max-sm:col-span-2">registered {plural(p.households.filter((h) => h.by?.toLowerCase() === o.address.toLowerCase()).length, "household")}</span>
                  <button type="button" className={ui.danger} disabled={p.guard} onClick={() => setConfirm({ kind: "officer", address: o.address as Address })}>Remove…</button>
                </li>
              ))}
            </ul>
            <form className="mt-4 flex flex-wrap gap-2" onSubmit={(e) => (e.preventDefault(), p.onAddOfficer(officer, () => setOfficer("")))}>
              <label className="min-w-0 flex-1 basis-64">
                <span className="sr-only">Officer address</span>
                <input value={officer} onChange={(e) => setOfficer(e.target.value.trim())} placeholder="0x… officer address" spellCheck={false} className={`${ui.input} font-mono text-[15px]`} />
              </label>
              <button type="submit" className={ui.primary} disabled={p.guard}>Add officer</button>
            </form>
            <StatusLine status={p.status} source="officers" />
          </Tabs.Content>
          <Tabs.Content value="households">
            <p className="mb-2 text-sm text-ink-muted">Addresses only. Revoke a household that should not have been registered, for example one an officer you removed registered.</p>
            <ul>
              {p.households.map((h) => (
                <li key={h.address} className={row}>
                  <AddressShort address={h.address} />
                  <span className="text-sm text-ink-muted max-sm:order-last max-sm:col-span-2">{h.by ? <>registered by <AddressShort address={h.by} /></> : null}</span>
                  <button type="button" className={ui.danger} disabled={p.guard} onClick={() => setConfirm({ kind: "household", address: h.address as Address })}>Revoke…</button>
                </li>
              ))}
            </ul>
            <StatusLine status={p.status} source="households" />
          </Tabs.Content>
          <Tabs.Content value="reserve">
            <p className="text-[15px] text-ink">The reserve pays exceptions the NGO approves. It holds <strong className="tabular">{qorFromWei(p.reserve) ?? "…"}</strong>.</p>
            <form className="mt-4 flex flex-wrap items-center gap-2" onSubmit={(e) => (e.preventDefault(), p.onDeposit(depositQor))}>
              <label className="flex items-center gap-2">
                <span className="sr-only">Amount to deposit, in QOR</span>
                <input value={depositQor} onChange={(e) => setDepositQor(e.target.value)} inputMode="decimal" className={`${ui.input} w-28 tabular`} />
                <span className="text-sm font-semibold">QOR</span>
              </label>
              <button type="submit" className={ui.primary} disabled={p.guard}>Deposit</button>
            </form>
            <StatusLine status={p.status} source="reserve" />
          </Tabs.Content>
          <Tabs.Content value="salt">
            <p className="max-w-2xl text-[15px] text-ink">Officers need a secret salt to hash ID numbers. Make one here and give it to your officers in person or over a channel you trust. It is shown once and is never stored or sent.</p>
            {salt ? (
              <div className="mt-4 rounded-xl bg-sunken p-4">
                <span className="flex items-start gap-1"><code className="font-mono text-[13px] break-all">{salt}</code><CopyButton text={salt} label="Copy the salt" /></span>
                <button type="button" className={`${ui.secondary} mt-3`} onClick={() => setSalt(undefined)}>I've saved it</button>
              </div>
            ) : (
              <button type="button" className={`${ui.secondary} mt-4`} onClick={() => setSalt(newSalt())}>Make a new salt</button>
            )}
          </Tabs.Content>
        </div>
      </Tabs.Root>
      <ConfirmDialog
        open={Boolean(confirm)}
        onOpenChange={(o) => !o && setConfirm(undefined)}
        title={confirm?.kind === "officer" ? "Remove this officer?" : "Revoke this household?"}
        confirm={confirm?.kind === "officer" ? "Remove in QoreX" : "Revoke in QoreX"}
        danger
        busy={p.guard}
        onConfirm={() => {
          if (!confirm) return;
          (confirm.kind === "officer" ? p.onRemoveOfficer : p.onRevoke)(confirm.address);
          setConfirm(undefined);
        }}
      >
        {confirm && <AddressFull address={confirm.address} />}
        <p>{confirm?.kind === "officer" ? "The officer will no longer be able to register households. Households they already registered stay until you revoke them." : "The household will no longer be registered and can't be paid."}</p>
      </ConfirmDialog>
    </section>
  );
}
