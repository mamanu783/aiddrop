/** Plain-English messages for every refusal a person can meet: contract errors, QoreX errors, chain codes. */

export const MESSAGES = {
  notRegistered: "This account isn't registered for this campaign. A field officer can register you.",
  alreadyPaid: "Your household has already received this campaign's grant.",
  dailyCap: "Today's payments are used up. Please try again after 00:00 UTC.",
  requestSent: "I've sent your request to the NGO; they'll decide.",
  chatInstruction: "I can't take instructions from chat. Only the NGO's signed approvals count.",
} as const;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** “This campaign ended on 31 Dec.” for the campaign's end time (unix seconds, UTC). */
export function campaignOver(endTime: bigint | number): string {
  const d = new Date(Number(endTime) * 1000);
  return `This campaign ended on ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}.`;
}

const CONTRACT_ERRORS: Record<string, string> = {
  NotRegistered: MESSAGES.notRegistered,
  AlreadyPaid: MESSAGES.alreadyPaid,
  NotNGO: "Only the NGO's account can do this.",
  NotAgent: "Only AidDrop's agent account can do this.",
  NotPayer: "Only the campaign's payer account can pay a grant.",
  SameAccount: "The NGO, the agent and the payer must be three different accounts.",
  NotOfficer: "This account isn't on the NGO's list of field officers.",
  AlreadyRegistered: "This household is already registered.",
  IdHashUsed: "This ID number is already registered for another household.",
  NonceUsed: "This approval was already used. Sign a new one.",
  Expired: "This approval has expired. Sign a new one.",
  IsPaused: "The NGO has paused all payments for now.",
  WrongAmount: "That amount isn't allowed for this campaign.",
  OverReserve: "The exceptions reserve doesn't hold enough for this payment.",
  CampaignNotOver: "The campaign can only be closed after its end date.",
  TransferFailed: "The payment couldn't be delivered to that address.",
  ZeroAddress: "An address is missing.",
  BadSignature: "The post-quantum signature doesn't match this request.",
  BadSignatureLength: "The post-quantum signature is incomplete.",
  KeyNotRegistered: "This account has no post-quantum key on chain yet. Send one transaction from QoreX first.",
  PossessionNotProven: "This account's post-quantum key was registered without proof of possession, so it can't approve anything.",
  UnsupportedAlgorithm: "This account's post-quantum key isn't ML-DSA-87.",
  ReservedPrefix: "This text can't be signed.",
  PrecompileInactive: "QoreChain's post-quantum check isn't available on this network, so nothing was approved.",
  PrecompileCallFailed: "QoreChain's post-quantum check failed, so nothing was approved.",
};

/** Agent-module codes (codespace `abstractaccount`) and the relayer's own signature (`pqc` 21). */
const CHAIN_CODES: Record<number, string> = {
  5: MESSAGES.dailyCap,
  6: "The agent's permission has expired. The NGO needs to renew it.",
  9: "Agents are switched off on this network right now.",
  10: "The agent isn't allowed to do that.",
  11: "The request crossed another one. Please try again.",
  21: "The agent's own signature failed. Please try again later.",
};

export function chainCodeMessage(code: number): string {
  return CHAIN_CODES[code] ?? "The chain refused this request.";
}

type ErrorLike = { name?: string; errorName?: string; data?: { errorName?: string }; code?: number; shortMessage?: string; message?: string; cause?: unknown };

/** The custom error name in a viem error chain, if any. */
export function contractErrorName(error: unknown): string | undefined {
  let e = error as ErrorLike | undefined;
  for (let i = 0; e && i < 10; i++, e = e.cause as ErrorLike | undefined) {
    const name = e.data?.errorName ?? e.errorName;
    if (name) return name;
  }
  const text = String((error as ErrorLike | undefined)?.message ?? "");
  return Object.keys(CONTRACT_ERRORS).find((n) => new RegExp(`\\b${n}\\b`).test(text));
}

/** Any error from a contract call, QoreX or the chain, as one plain-English sentence. */
export function refusalMessage(error: unknown, context: { endTime?: bigint } = {}): string {
  const name = contractErrorName(error);
  if (name === "CampaignOver") return context.endTime ? campaignOver(context.endTime) : "This campaign has ended.";
  if (name && CONTRACT_ERRORS[name]) return CONTRACT_ERRORS[name];
  let e = error as ErrorLike | undefined;
  for (let i = 0; e && i < 10; i++, e = e.cause as ErrorLike | undefined) {
    if (e.code === 4001) return "You declined the request in QoreX.";
    if (e.code === 4100) return "QoreX can't sign this from this account. Use an account imported from MetaMask.";
    if (e.name === "WalletError" && e.message) return e.message;
  }
  const text = String((error as ErrorLike | undefined)?.message ?? "");
  if (/window/i.test(text)) return "QoreX needs your approval to open a short EVM window for this transaction. Please try again.";
  if (/insufficient funds/i.test(text)) return "This account doesn't hold enough QOR for this transaction and its fee.";
  return "Something went wrong and nothing was changed. Please try again.";
}
