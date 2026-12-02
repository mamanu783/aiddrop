import { signWithQorex } from "@aiddrop/chain";
import { useState } from "react";
import { formatEther, isAddress, parseEther, type Address, type Hex } from "viem";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";

import { CAMPAIGN_ADDRESS, CHAIN_ID, REGISTRY_ADDRESS, campaignAbi, registryAbi } from "../../chain/generated/contracts.js";
import { COSMOS_CHAIN_ID, txLink } from "../../chain/rest.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { Notice } from "../../ui/Notice.js";
import { refusalMessage } from "../../ui/refusals.js";
import { useCampaign, useCampaignEvents } from "../donors/DonorDashboard.js";
import { newSalt } from "../officer/idHash.js";
import { exceptionText, newNonce, pauseText } from "./exceptionText.js";

type Status = { tone: "info" | "ok" | "refused"; text: string; hash?: string };
const HOUR = 3600n;

function useAction() {
  const [status, setStatus] = useState<Status>();
  const [busy, setBusy] = useState(false);
  async function run(steps: (say: (text: string) => void) => Promise<{ text: string; hash?: string }>, endTime?: bigint) {
    setBusy(true);
    try {
      setStatus({ tone: "ok", ...(await steps((text) => setStatus({ tone: "info", text }))) });
    } catch (err) {
      setStatus({ tone: "refused", text: err instanceof Error && err.name === "ApiRefusal" ? err.message : refusalMessage(err, { endTime }) });
    } finally {
      setBusy(false);
    }
  }
  return { status, busy, run };
}

async function postJson(path: string, body: unknown): Promise<{ text: string; hash?: string }> {
  const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body, (_k, v) => (typeof v === "bigint" ? v.toString() : v)) });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; reply?: string; txHash?: string };
  if (!res.ok || !data.ok) throw Object.assign(new Error(data.reply ?? "The agent couldn't relay this. Please try again."), { name: "ApiRefusal" });
  return { text: data.reply ?? "Done.", hash: data.txHash };
}

function StatusLine({ status }: { status?: Status }) {
  if (!status) return null;
  return (
    <Notice tone={status.tone}>
      {status.text}{" "}
      {status.hash && (
        <a href={txLink(status.hash)} target="_blank" rel="noreferrer">
          View the transaction
        </a>
      )}
    </Notice>
  );
}

export function NgoConsole() {
  const { address } = useAccount();
  const client = usePublicClient();
  const { writeContractAsync } = useWriteContract();
  const campaign = useCampaign();
  const events = useCampaignEvents();
  const [officer, setOfficer] = useState("");
  const [depositQor, setDepositQor] = useState("10");
  const [salt, setSalt] = useState<Hex>();
  const action = useAction();
  const isNgo = Boolean(address && campaign.ngo && address.toLowerCase() === campaign.ngo.toLowerCase());

  async function send(pending: Promise<Hex>) {
    const hash = await pending;
    const receipt = await client!.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") throw new Error("The transaction was reverted on chain.");
    return hash;
  }

  const addOfficer = () =>
    action.run(async (say) => {
      if (!isAddress(officer)) throw new Error("Enter the officer's full 0x address.");
      say("Approve adding the officer in QoreX.");
      const hash = await send(writeContractAsync({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "addOfficer", args: [officer as Address], chainId: CHAIN_ID }));
      setOfficer("");
      return { text: "The officer can now register households.", hash };
    });

  const removeOfficer = (who: Address) =>
    action.run(async (say) => {
      say("Approve removing the officer in QoreX.");
      const hash = await send(writeContractAsync({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "removeOfficer", args: [who], chainId: CHAIN_ID }));
      await events.refetch();
      return { text: "The officer can no longer register households. Households they already registered stay until you revoke them below.", hash };
    });

  const revokeHousehold = (who: Address) =>
    action.run(async (say) => {
      say("Approve revoking the household in QoreX.");
      const hash = await send(writeContractAsync({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "revokeHousehold", args: [who], chainId: CHAIN_ID }));
      await events.refetch();
      return { text: "The household is no longer registered and can't be paid.", hash };
    });

  const deposit = () =>
    action.run(async (say) => {
      say("Approve the deposit in QoreX.");
      const hash = await send(writeContractAsync({ address: CAMPAIGN_ADDRESS, abi: campaignAbi, functionName: "deposit", value: parseEther(depositQor), chainId: CHAIN_ID }));
      await campaign.refetch();
      return { text: `Deposited ${depositQor} QOR into the exceptions reserve.`, hash };
    });

  const setPaused = (paused: boolean, viaAgent: boolean) =>
    action.run(async (say) => {
      const nonce = newNonce();
      const expiry = BigInt(Math.floor(Date.now() / 1000)) + HOUR;
      say(`Check the ${paused ? "pause" : "resume"} text in QoreX and sign it.`);
      const signed = await signWithQorex({ chainId: COSMOS_CHAIN_ID, signer: address!, text: pauseText(CAMPAIGN_ADDRESS, paused, nonce, expiry) });
      if (viaAgent) {
        say("Sending your signed instruction to the agent.");
        return postJson("/api/instruct", { paused, nonce, expiry, signature: signed.raw });
      }
      say("Approve the transaction in QoreX.");
      const hash = await send(writeContractAsync({ address: CAMPAIGN_ADDRESS, abi: campaignAbi, functionName: "setPaused", args: [paused, nonce, expiry, signed.pqSignatureHex], chainId: CHAIN_ID }));
      await campaign.refetch();
      return { text: paused ? "All payments are paused." : "Payments are open again.", hash };
    }, campaign.endTime);

  const approve = (household: Address, amount: bigint) =>
    action.run(async (say) => {
      const nonce = newNonce();
      const expiry = BigInt(Math.floor(Date.now() / 1000)) + HOUR;
      say(`Check the exception text in QoreX: ${formatEther(amount)} QOR to this household. Sign it to approve.`);
      const signed = await signWithQorex({ chainId: COSMOS_CHAIN_ID, signer: address!, text: exceptionText(CAMPAIGN_ADDRESS, household, amount, nonce, expiry) });
      say("Sending your approval to the agent, which pays it from the reserve.");
      const result = await postJson("/api/approve", { household, amount, nonce, expiry, signature: signed.raw });
      await events.refetch();
      return result;
    }, campaign.endTime);

  const logs = events.data ?? [];
  const lastEvent = (added: string, removed: string, key: "officer" | "household") => {
    const state = new Map<string, { address: string; by?: string; live: boolean }>();
    for (const l of logs) {
      if (l.eventName !== added && l.eventName !== removed) continue;
      const address = String(l.args[key]);
      state.set(address.toLowerCase(), { address, by: l.args.officer ? String(l.args.officer) : undefined, live: l.eventName === added });
    }
    return [...state.values()].filter((x) => x.live);
  };
  const officers = lastEvent("OfficerAdded", "OfficerRemoved", "officer");
  const households = lastEvent("Registered", "HouseholdRevoked", "household");
  const paidCount = new Map<string, number>();
  for (const l of logs.filter((x) => x.eventName === "ExceptionPaid")) {
    const key = `${String(l.args.household).toLowerCase()}-${String(l.args.amount)}`;
    paidCount.set(key, (paidCount.get(key) ?? 0) + 1);
  }
  const open = logs
    .filter((l) => l.eventName === "ExceptionRequested")
    .filter((l) => {
      const key = `${String(l.args.household).toLowerCase()}-${String(l.args.amount)}`;
      const n = paidCount.get(key) ?? 0;
      if (n > 0) paidCount.set(key, n - 1);
      return n === 0;
    });

  return (
    <section>
      <h1>NGO console</h1>
      <p>
        Campaign <AddressFull address={CAMPAIGN_ADDRESS} />: grant {campaign.grantSize !== undefined ? formatEther(campaign.grantSize) : "…"} QOR,
        reserve {campaign.reserve !== undefined ? formatEther(campaign.reserve) : "…"} QOR, ends{" "}
        {campaign.endTime ? new Date(Number(campaign.endTime) * 1000).toUTCString() : "…"}, payments{" "}
        {campaign.paused ? "paused" : "open"}.
      </p>
      {!address && <Notice>Connect the NGO's account in QoreX.</Notice>}
      {address && campaign.ngo && !isNgo && <Notice tone="refused">Only the NGO's account can do this.</Notice>}
      <StatusLine status={action.status} />

      <h2>Exception requests</h2>
      {open.length === 0 ? <p>No open requests.</p> : (
        <ul>
          {open.map((l) => (
            <li key={`${l.transactionHash}-${l.logIndex}`}>
              #{String(l.args.id)}: <AddressFull address={String(l.args.household)} /> asks for {formatEther(l.args.amount as bigint)} QOR{" "}
              <button disabled={!isNgo || action.busy} onClick={() => approve(l.args.household as Address, l.args.amount as bigint)}>
                Approve in QoreX
              </button>
            </li>
          ))}
        </ul>
      )}

      <h2>Pause or resume every payment</h2>
      <p>Your ML-DSA signature is checked on chain. Send it yourself, or hand it to the agent to relay.</p>
      <button disabled={!isNgo || action.busy} onClick={() => setPaused(!campaign.paused, false)}>
        {campaign.paused ? "Resume" : "Pause"} (send from QoreX)
      </button>{" "}
      <button disabled={!isNgo || action.busy} onClick={() => setPaused(!campaign.paused, true)}>
        {campaign.paused ? "Resume" : "Pause"} (relay through the agent)
      </button>

      <h2>Field officers</h2>
      <input value={officer} onChange={(e) => setOfficer(e.target.value)} placeholder="0x… officer address" style={{ width: "26rem", maxWidth: "100%" }} />{" "}
      <button disabled={!isNgo || action.busy} onClick={addOfficer}>
        Add officer
      </button>
      {events.error && <Notice tone="refused">The lists below couldn't be read from the chain right now; they are unknown, not empty.</Notice>}
      <ul>
        {officers.map((o) => (
          <li key={o.address}>
            <AddressFull address={o.address} />{" "}
            <button disabled={!isNgo || action.busy} onClick={() => removeOfficer(o.address as Address)}>
              Remove
            </button>
          </li>
        ))}
      </ul>

      <h2>Registered households</h2>
      <p>Addresses only. Revoke a household that should not have been registered, for example one an officer you removed registered.</p>
      <ul>
        {households.map((h) => (
          <li key={h.address}>
            <AddressFull address={h.address} /> registered by {h.by ? <AddressFull address={h.by} /> : null}{" "}
            <button disabled={!isNgo || action.busy} onClick={() => revokeHousehold(h.address as Address)}>
              Revoke
            </button>
          </li>
        ))}
      </ul>

      <h2>Exceptions reserve</h2>
      <input value={depositQor} onChange={(e) => setDepositQor(e.target.value)} inputMode="decimal" style={{ width: "6rem" }} /> QOR{" "}
      <button disabled={!isNgo || action.busy} onClick={deposit}>
        Deposit
      </button>

      <h2>Campaign salt</h2>
      <p>
        Officers need a secret salt to hash ID numbers. Make one here and give it to your officers in person or over a channel you
        trust. It is shown once and is never stored or sent.
      </p>
      {salt ? (
        <Notice>
          <code style={{ wordBreak: "break-all" }}>{salt}</code>{" "}
          <button onClick={() => setSalt(undefined)}>Hide</button>
        </Notice>
      ) : (
        <button onClick={() => setSalt(newSalt())}>Make a new salt</button>
      )}
    </section>
  );
}
