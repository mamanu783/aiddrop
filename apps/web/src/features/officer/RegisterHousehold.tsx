import { signWithQorex } from "@aiddrop/chain";
import { CircleCheck, ExternalLink, Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { isAddress, type Address, type Hex } from "viem";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";

import { CHAIN_ID, REGISTRY_ADDRESS, registryAbi } from "../../chain/generated/contracts.js";
import { COSMOS_CHAIN_ID, txLink } from "../../chain/rest.js";
import { AddressShort, CopyButton } from "../../ui/AddressShort.js";
import { groupedAddress, shortAddress } from "../../ui/format.js";
import { Notice } from "../../ui/Notice.js";
import { QorexMissing } from "../../ui/QorexMissing.js";
import { refusalMessage } from "../../ui/refusals.js";
import { Stepper, type StepState } from "../../ui/Stepper.js";
import { ui } from "../../ui/styles.js";
import { newNonce } from "../ngo/exceptionText.js";
import { idHash } from "./idHash.js";
import { registrationText } from "./registrationText.js";

const REGISTRATION_SECONDS = 3600n;
const STEPS = ["Hash the ID in your browser", "Sign the text in QoreX", "Send to the registry"];

type Status = { tone: "info" | "ok" | "refused"; text: string; hash?: Hex; step: number; target?: string };

export function RegisterHousehold() {
  const { address } = useAccount();
  const client = usePublicClient();
  const { writeContractAsync } = useWriteContract();
  const [household, setHousehold] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const [salt, setSalt] = useState("");
  const [showSalt, setShowSalt] = useState(false);
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<Status>();
  const [busy, setBusy] = useState(false);
  const officer = useReadContract({
    address: REGISTRY_ADDRESS,
    abi: registryAbi,
    functionName: "isOfficer",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(address) },
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!address || !client) return;
    setBusy(true);
    let step = 0;
    try {
      if (!isAddress(household)) throw new Error("Enter the household's full 0x address.");
      setStatus({ tone: "info", text: "Working out the ID hash in your browser…", step });
      const hash = await idHash(salt.trim() as Hex, idNumber);
      const target = household as Address;
      if (await client.readContract({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "isRegistered", args: [target] })) {
        throw Object.assign(new Error("AlreadyRegistered"), { errorName: "AlreadyRegistered" });
      }
      if (await client.readContract({ address: REGISTRY_ADDRESS, abi: registryAbi, functionName: "usedIdHash", args: [hash] })) {
        throw Object.assign(new Error("IdHashUsed"), { errorName: "IdHashUsed" });
      }
      const nonce = newNonce();
      const expiry = BigInt(Math.floor(Date.now() / 1000)) + REGISTRATION_SECONDS;
      step = 1;
      setStatus({ tone: "info", text: "Check the registration text in QoreX and sign it.", step });
      const signed = await signWithQorex({ chainId: COSMOS_CHAIN_ID, signer: address, text: registrationText(REGISTRY_ADDRESS, address, target, hash, nonce, expiry) });
      step = 2;
      setStatus({ tone: "info", text: "Now approve the registration transaction in QoreX.", step });
      const tx = await writeContractAsync({
        address: REGISTRY_ADDRESS,
        abi: registryAbi,
        functionName: "register",
        args: [target, hash, nonce, expiry, signed.pqSignatureHex],
        chainId: CHAIN_ID,
      });
      const receipt = await client.waitForTransactionReceipt({ hash: tx });
      if (receipt.status !== "success") throw new Error("The registration was reverted on chain.");
      setStatus({ tone: "ok", text: "Registered. The household can now ask for help.", hash: tx, step: 3, target });
      setIdNumber("");
      setHousehold("");
      setTouched(false);
    } catch (err) {
      const text = err instanceof Error && /^Enter |^The campaign salt/.test(err.message) ? err.message : refusalMessage(err);
      setStatus({ tone: "refused", text, step });
    } finally {
      setBusy(false);
    }
  }

  const stepState = (i: number): StepState => (!status ? "todo" : i < status.step ? "done" : i === status.step ? (status.tone === "refused" ? "failed" : "now") : "todo");
  const badAddress = touched && household !== "" && !isAddress(household);
  const done = status?.tone === "ok" ? status : undefined;

  if (done) {
    return (
      <section className="mx-auto w-full max-w-2xl px-4 pb-10 pt-8 sm:px-6 sm:pt-12" aria-labelledby="done-title">
        <div className={`${ui.card} rounded-[var(--radius-panel)] p-7 sm:p-10`} role="status">
          <CircleCheck aria-hidden className="size-10 text-paid" strokeWidth={1.6} />
          <h1 id="done-title" className={`${ui.h2} mt-4`}>Registered</h1>
          <p className="mt-2 text-[17px] text-ink">The household can now ask for help.</p>
          <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
            {done.target && <AddressShort address={done.target} />}
            {done.hash && (
              <a href={txLink(done.hash)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-ink underline underline-offset-4">
                View the transaction <ExternalLink aria-hidden className="size-3.5" />
              </a>
            )}
          </p>
          <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-gold-line bg-gold-soft px-3 py-1.5 text-sm font-semibold text-ink">
            <ShieldCheck aria-hidden className="size-4" /> Signature checked on chain (ML-DSA)
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button type="button" className={ui.primary} onClick={() => setStatus(undefined)}>Register the next household</button>
            <button type="button" className={ui.link + " text-sm"} onClick={() => (setSalt(""), setStatus(undefined))}>Forget the salt</button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto grid w-full max-w-6xl gap-8 px-4 pb-10 pt-8 sm:px-6 sm:pt-12 lg:grid-cols-[1fr_22rem] lg:px-8" aria-labelledby="officer-title">
      <div className="max-w-xl">
        <p className={ui.eyebrow}>Field officer</p>
        <h1 id="officer-title" className={`${ui.h1} mt-3`}>Register a <em className="italic">household</em></h1>
        <p className="mt-4 text-[16px] text-ink-muted">
          After checking the household in person, enter its address, its ID number and this campaign's salt from the NGO. Your browser turns the ID number and salt into a hash; neither leaves this page, and only the hash goes on chain.
        </p>
        <div className="mt-6 grid gap-3">
          <QorexMissing purpose="sign registrations" />
          {!address && <Notice>Connect your officer account in QoreX.</Notice>}
          {address && officer.data === true && (
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-ink"><ShieldCheck aria-hidden className="size-4 text-paid" />On the NGO's officer list ({shortAddress(address)})</p>
          )}
          {address && officer.data === false && (
            <Notice tone="refused">
              This account isn't on the NGO's list of field officers.
              <span className="mt-1 flex items-center gap-1 text-ink-muted">Ask the NGO to add <code className="font-mono text-[13px] text-ink">{shortAddress(address)}</code><CopyButton text={address} label="Copy your address" /></span>
            </Notice>
          )}
        </div>
        <form onSubmit={submit} className="mt-8 grid gap-6">
          <label className="grid gap-2">
            <span className={ui.label}>Household address</span>
            <input value={household} onChange={(e) => setHousehold(e.target.value.trim())} onBlur={() => setTouched(true)} required autoComplete="off" spellCheck={false} placeholder="0x…" aria-invalid={badAddress} aria-describedby="household-echo" className={`${ui.input} font-mono text-[15px] ${badAddress ? "border-refused" : ""}`} />
            <span id="household-echo" className="text-sm">
              {badAddress ? <span className="text-refused">Enter the household's full 0x address.</span> : household ? <code className="font-mono text-[13px] break-all text-ink-muted">{groupedAddress(household)}</code> : <span className="text-ink-muted">Shown back in groups of four so you can compare it.</span>}
            </span>
          </label>
          <label className="grid gap-2">
            <span className="flex flex-wrap items-center justify-between gap-2"><span className={ui.label}>ID number</span><span className="inline-flex items-center gap-1 text-xs text-ink-muted"><Lock aria-hidden className="size-3.5" />never leaves this page</span></span>
            <input value={idNumber} onChange={(e) => setIdNumber(e.target.value)} required autoComplete="off" spellCheck={false} className={ui.input} />
          </label>
          <div className="grid gap-2">
            <label htmlFor="salt" className="flex flex-wrap items-center justify-between gap-2"><span className={ui.label}>Campaign salt</span><span className="inline-flex items-center gap-1 text-xs text-ink-muted"><Lock aria-hidden className="size-3.5" />never leaves this page</span></label>
            <div className="flex gap-2">
              <input id="salt" type={showSalt ? "text" : "password"} value={salt} onChange={(e) => setSalt(e.target.value)} required autoComplete="off" spellCheck={false} className={`${ui.input} font-mono`} />
              <button type="button" onClick={() => setShowSalt((v) => !v)} className={`${ui.secondary} shrink-0`} aria-pressed={showSalt}>
                {showSalt ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
                {showSalt ? "Hide" : "Show"}
              </button>
            </div>
          </div>
          <div>
            <button type="submit" disabled={busy || !address || officer.data !== true} className={`${ui.primary} max-sm:w-full`}>Check and sign</button>
          </div>
        </form>
      </div>
      <aside aria-label="What you're signing" className={`${ui.card} h-fit p-6 lg:sticky lg:top-28 ${status ? "" : "max-lg:hidden"}`}>
        <p className="font-serif text-xl font-medium text-ink">You're signing</p>
        <dl className="mt-4 grid gap-3 text-sm">
          <div><dt className="text-ink-muted">Household</dt><dd className="mt-0.5 text-ink">{isAddress(household) ? <code className="font-mono text-[13px] break-all">{groupedAddress(household)}</code> : "the address you enter"}</dd></div>
          <div><dt className="text-ink-muted">Officer</dt><dd className="mt-0.5 text-ink">{address ? `you, ${shortAddress(address)}` : "your account"}</dd></div>
          <div><dt className="text-ink-muted">ID</dt><dd className="mt-0.5 text-ink">a hash only</dd></div>
          <div><dt className="text-ink-muted">Valid for</dt><dd className="mt-0.5 text-ink">1 hour</dd></div>
        </dl>
        <div className="mt-6 border-t border-hairline pt-5">
          <Stepper label="Registration steps" steps={STEPS.map((label, i) => ({ label, state: stepState(i) }))} />
        </div>
        {status && <Notice tone={status.tone === "refused" ? "refused" : "info"} className="mt-5">{status.text}</Notice>}
      </aside>
    </section>
  );
}
