import { signWithQorex, signedText } from "@aiddrop/chain";
import { useCallback, useState } from "react";
import type { Address } from "viem";

import { CAMPAIGN_ADDRESS } from "../../chain/generated/contracts.js";
import { COSMOS_CHAIN_ID } from "../../chain/rest.js";
import { newNonce } from "../ngo/exceptionText.js";

const SESSION_SECONDS = 12n * 3600n;

/** `aiddrop-v1|session|9800|<campaign>|<household>|<nonce>|<expiry>` */
export function sessionText(campaign: Address, household: Address, nonce: bigint, expiry: bigint): string {
  return signedText("aiddrop-v1", "session", [{ address: campaign }, { address: household }, { uint: nonce }, { uint: expiry }]);
}

export interface Session {
  household: Address;
  nonce: string;
  expiry: string;
  /** The object QoreX's signArbitrary returned: both signature layers, checked by the backend. */
  signature: unknown;
}

const key = (household: Address) => `aiddrop-session-${household.toLowerCase()}`;

function stored(household?: Address): Session | undefined {
  if (!household) return undefined;
  const raw = sessionStorage.getItem(key(household));
  if (!raw) return undefined;
  const s = JSON.parse(raw) as Session;
  return BigInt(s.expiry) > BigInt(Math.floor(Date.now() / 1000)) + 60n ? s : undefined;
}

/** The household signs one session text in QoreX; every chat message then carries it. */
export function useSession(household?: Address) {
  const [session, setSession] = useState<Session | undefined>(() => stored(household));
  const current = session && household && session.household.toLowerCase() === household.toLowerCase() ? session : stored(household);

  const start = useCallback(async () => {
    if (!household) throw new Error("Connect your account in QoreX first.");
    const nonce = newNonce();
    const expiry = BigInt(Math.floor(Date.now() / 1000)) + SESSION_SECONDS;
    const signed = await signWithQorex({ chainId: COSMOS_CHAIN_ID, signer: household, text: sessionText(CAMPAIGN_ADDRESS, household, nonce, expiry) });
    const s: Session = { household, nonce: nonce.toString(), expiry: expiry.toString(), signature: signed.raw };
    sessionStorage.setItem(key(household), JSON.stringify(s));
    setSession(s);
    return s;
  }, [household]);

  return { session: current, start };
}
