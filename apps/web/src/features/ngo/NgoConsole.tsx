import { signWithQorex } from "@aiddrop/chain";
import { useState } from "react";
import { formatEther, isAddress, parseEther, type Address, type Hex } from "viem";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";

import { CAMPAIGN_ADDRESS, CHAIN_ID, REGISTRY_ADDRESS, campaignAbi, registryAbi } from "../../chain/generated/contracts.js";
import { COSMOS_CHAIN_ID } from "../../chain/rest.js";
import { Notice } from "../../ui/Notice.js";
import { QorexMissing } from "../../ui/QorexMissing.js";
import { ui } from "../../ui/styles.js";
import { useNow } from "../../ui/useNow.js";
import { useAgentExecutions, useAgentStatus, useCampaign, useCampaignEvents } from "../donors/DonorDashboard.js";
import { exceptionText, newNonce, pauseText } from "./exceptionText.js";
import { HealthStrip, healthWarnings } from "./HealthStrip.js";
import { NeedsYou, type OpenRequest } from "./NeedsYou.js";
import { NgoTabs, type Member } from "./NgoTabs.js";
import { PauseDialog } from "./PauseDialog.js";
import { ReviewSheet } from "./ReviewSheet.js";
import { postJson, useAction } from "./useAction.js";

const HOUR = 3600n;

export function NgoConsole() {
  const { address } = useAccount();
  const client = usePublicClient();
  const { writeContractAsync } = useWriteContract();
  const campaign = useCampaign();
  const events = useCampaignEvents();
  const status = useAgentStatus();
  const executions = useAgentExecutions(campaign.agentAccount);
  const now = useNow(60_000);
  const action = useAction();
  const [review, setReview] = useState<OpenRequest>();
  const [pauseOpen, setPauseOpen] = useState(false);
  const isNgo = Boolean(address && campaign.ngo && address.toLowerCase() === campaign.ngo.toLowerCase());

  async function send(pending: Promise<Hex>) {
    const hash = await pending;
    const receipt = await client!.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") throw new Error("The transaction was reverted on chain.");
    return hash;
  }

  const addOfficer = (officer: string, done: () => void) =>
    action.run("officers", async (say) => {
      if (!isAddress(officer)) throw new Error("Enter the officer's full 0x address.");
      say("Approve adding the officer in QoreX.");
      const hash = await send(writeContractAsync({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "addOfficer", args: [officer as Address], chainId: CHAIN_ID }));
      done();
      return { text: "The officer can now register households.", hash };
    });

  const removeOfficer = (who: Address) =>
    action.run("officers", async (say) => {
      say("Approve removing the officer in QoreX.");
      const hash = await send(writeContractAsync({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "removeOfficer", args: [who], chainId: CHAIN_ID }));
      await events.refetch();
      return { text: "The officer can no longer register households. Households they already registered stay until you revoke them below.", hash };
    });

  const revokeHousehold = (who: Address) =>
    action.run("households", async (say) => {
      say("Approve revoking the household in QoreX.");
      const hash = await send(writeContractAsync({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "revokeHousehold", args: [who], chainId: CHAIN_ID }));
      await events.refetch();
      return { text: "The household is no longer registered and can't be paid.", hash };
    });

  const deposit = (depositQor: string) =>
    action.run("reserve", async (say) => {
      say("Approve the deposit in QoreX.");
      const hash = await send(writeContractAsync({ address: CAMPAIGN_ADDRESS, abi: campaignAbi, functionName: "deposit", value: parseEther(depositQor), chainId: CHAIN_ID }));
      await campaign.refetch();
      return { text: `Deposited ${depositQor} QOR into the exceptions reserve.`, hash };
    });

  const setPaused = (paused: boolean, viaAgent: boolean) =>
    action.run("pause", async (say) => {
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

  const approve = (r: OpenRequest) =>
    action.run(`approve-${r.id}`, async (say) => {
      const nonce = newNonce();
      const expiry = BigInt(Math.floor(Date.now() / 1000)) + HOUR;
      say(`Check the exception text in QoreX: ${formatEther(r.amount)} QOR to this household. Sign it to approve.`);
      const signed = await signWithQorex({ chainId: COSMOS_CHAIN_ID, signer: address!, text: exceptionText(CAMPAIGN_ADDRESS, r.household, r.amount, nonce, expiry) });
      say("Sending your approval to the agent, which pays it from the reserve.");
      const result = await postJson("/api/approve", { household: r.household, amount: r.amount, nonce, expiry, signature: signed.raw });
      await events.refetch();
      return result;
    }, campaign.endTime);

  const logs = events.data ?? [];
  const lastEvent = (added: string, removed: string, key: "officer" | "household"): Member[] => {
    const state = new Map<string, Member & { live: boolean }>();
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
  const paidHouseholds = executions.data ? new Set(executions.data.items.filter((x) => x.success && x.household).map((x) => x.household!.toLowerCase())) : undefined;
  const open: OpenRequest[] = logs
    .filter((l) => l.eventName === "ExceptionRequested")
    .filter((l) => {
      const key = `${String(l.args.household).toLowerCase()}-${String(l.args.amount)}`;
      const n = paidCount.get(key) ?? 0;
      if (n > 0) paidCount.set(key, n - 1);
      return n === 0;
    })
    .map((l) => {
      const household = String(l.args.household) as Address;
      return { id: String(l.args.id), household, amount: l.args.amount as bigint, registeredBy: households.find((h) => h.address.toLowerCase() === household.toLowerCase())?.by, grantPaid: paidHouseholds?.has(household.toLowerCase()) };
    });
  const warnings = healthWarnings(status.data, campaign, now / 1000);
  const guard = !isNgo || action.busy;

  return (
    <section className="mx-auto grid w-full max-w-6xl gap-10 px-4 pb-10 pt-8 sm:px-6 sm:pt-12 lg:px-8" aria-labelledby="ngo-title">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className={ui.eyebrow}>NGO console · Flood relief campaign</p>
          <h1 id="ngo-title" className={`${ui.h1} mt-3`}>Run the <em className="italic">campaign</em></h1>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <p className="inline-flex items-center gap-2 text-sm font-semibold text-ink" role="status">
            <span aria-hidden className={`size-2.5 rounded-full ${campaign.paused === undefined ? "bg-control" : campaign.paused ? "bg-pending" : "bg-paid-fill"}`} />
            Payments {campaign.paused === undefined ? "…" : campaign.paused ? "paused" : "open"}
          </p>
          <button type="button" className={campaign.paused ? ui.secondary : ui.danger} disabled={guard || campaign.paused === undefined} onClick={() => (action.clear(), setPauseOpen(true))} title={!isNgo ? "Only the NGO's account can do this." : undefined}>
            {campaign.paused ? "Resume payments…" : "Pause all payments…"}
          </button>
        </div>
      </div>
      <div className="grid gap-3">
        <QorexMissing purpose="sign approvals" />
        {!address && <Notice>Connect the NGO's account in QoreX.</Notice>}
        {address && campaign.ngo && !isNgo && <Notice tone="refused">Only the NGO's account can do this.</Notice>}
        {action.status?.source === "pause" && !pauseOpen && <Notice tone={action.status.tone}>{action.status.text}</Notice>}
      </div>
      <HealthStrip s={status.data} failed={Boolean(status.error)} c={campaign} nowS={now / 1000} />
      <NeedsYou requests={open} warnings={warnings} reserve={campaign.reserve} maxException={campaign.maxException} onReview={(r) => (action.clear(), setReview(r))} unknown={Boolean(events.error)} />
      <NgoTabs officers={officers} households={households} unknown={Boolean(events.error)} guard={guard} status={action.status} onAddOfficer={addOfficer} onRemoveOfficer={removeOfficer} onRevoke={revokeHousehold} onDeposit={deposit} reserve={campaign.reserve} />
      <ReviewSheet request={review} reserve={campaign.reserve} onClose={() => setReview(undefined)} onSign={approve} status={action.status} busy={action.busy} disabled={!isNgo} />
      <PauseDialog open={pauseOpen} onOpenChange={setPauseOpen} paused={Boolean(campaign.paused)} onConfirm={(viaAgent) => setPaused(!campaign.paused, viaAgent)} status={action.status} busy={action.busy} />
    </section>
  );
}
