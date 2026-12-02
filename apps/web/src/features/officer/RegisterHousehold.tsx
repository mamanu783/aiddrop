import { signWithQorex } from "@aiddrop/chain";
import { useState, type FormEvent } from "react";
import { isAddress, type Address, type Hex } from "viem";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";

import { CHAIN_ID, REGISTRY_ADDRESS, registryAbi } from "../../chain/generated/contracts.js";
import { COSMOS_CHAIN_ID, txLink } from "../../chain/rest.js";
import { Notice } from "../../ui/Notice.js";
import { refusalMessage } from "../../ui/refusals.js";
import { newNonce } from "../ngo/exceptionText.js";
import { idHash } from "./idHash.js";
import { registrationText } from "./registrationText.js";

const REGISTRATION_SECONDS = 3600n;

type Status = { tone: "info" | "ok" | "refused"; text: string; hash?: Hex };

export function RegisterHousehold() {
  const { address } = useAccount();
  const client = usePublicClient();
  const { writeContractAsync } = useWriteContract();
  const [household, setHousehold] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const [salt, setSalt] = useState("");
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
    try {
      if (!isAddress(household)) throw new Error("Enter the household's full 0x address.");
      setStatus({ tone: "info", text: "Working out the ID hash in your browser…" });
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
      setStatus({ tone: "info", text: "Check the registration text in QoreX and sign it." });
      const signed = await signWithQorex({ chainId: COSMOS_CHAIN_ID, signer: address, text: registrationText(REGISTRY_ADDRESS, address, target, hash, nonce, expiry) });
      setStatus({ tone: "info", text: "Now approve the registration transaction in QoreX." });
      const tx = await writeContractAsync({
        address: REGISTRY_ADDRESS,
        abi: registryAbi,
        functionName: "register",
        args: [target, hash, nonce, expiry, signed.pqSignatureHex],
        chainId: CHAIN_ID,
      });
      const receipt = await client.waitForTransactionReceipt({ hash: tx });
      if (receipt.status !== "success") throw new Error("The registration was reverted on chain.");
      setStatus({ tone: "ok", text: "Registered. The household can now ask for help.", hash: tx });
      setIdNumber("");
      setHousehold("");
    } catch (err) {
      const text = err instanceof Error && /^Enter |^The campaign salt/.test(err.message) ? err.message : refusalMessage(err);
      setStatus({ tone: "refused", text });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h1>Register a household</h1>
      <p>
        After checking the household in person, enter its address, its ID number and this campaign's salt from the NGO. Your
        browser turns the ID number and salt into a hash; neither leaves this page, and only the hash goes on chain.
      </p>
      {!address && <Notice>Connect your officer account in QoreX.</Notice>}
      {address && officer.data === false && <Notice tone="refused">This account isn't on the NGO's list of field officers.</Notice>}
      <form onSubmit={submit} style={{ display: "grid", gap: "0.6rem", maxWidth: 560 }}>
        <label>
          Household address (0x)
          <input value={household} onChange={(e) => setHousehold(e.target.value)} required style={{ width: "100%" }} autoComplete="off" />
        </label>
        <label>
          ID number
          <input value={idNumber} onChange={(e) => setIdNumber(e.target.value)} required style={{ width: "100%" }} autoComplete="off" />
        </label>
        <label>
          Campaign salt
          <input type="password" value={salt} onChange={(e) => setSalt(e.target.value)} required style={{ width: "100%" }} autoComplete="off" />
        </label>
        <button type="submit" disabled={busy || !address || officer.data !== true}>
          {busy ? "Working…" : "Sign and register"}
        </button>
      </form>
      {status && (
        <Notice tone={status.tone}>
          {status.text}{" "}
          {status.hash && (
            <a href={txLink(status.hash)} target="_blank" rel="noreferrer">
              View the transaction
            </a>
          )}
        </Notice>
      )}
    </section>
  );
}
