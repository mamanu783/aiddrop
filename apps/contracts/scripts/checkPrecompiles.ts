/**
 * Live check of QoreChain's PQC precompiles on testnet with plain eth_call (never a state override,
 * which makes them answer 0x). Exits non-zero if either answers with empty data.
 */
import { createPublicClient, decodeFunctionResult, encodeFunctionData, http, parseAbi, type Address } from "viem";

const RPC = process.env.QORE_EVM_RPC ?? "https://evm-testnet.qore.host";
const ABI = parseAbi([
  "function pqcVerify(bytes pubkey, bytes signature, bytes message) view returns (bool)",
  "function pqcKeyStatus(address account) view returns (bool registered, uint8 algorithmId, bytes pubkey, bool possessionProven)",
]);
const VERIFY: Address = "0x0000000000000000000000000000000000000a01";
const KEY_STATUS: Address = "0x0000000000000000000000000000000000000a02";

const account = (process.argv[2] ?? process.env.AIDDROP_NGO) as Address | undefined;
if (!account) throw new Error("Pass an account address, or set AIDDROP_NGO in .env");

const client = createPublicClient({ transport: http(RPC) });
console.log(`rpc: ${RPC}  chain id: ${await client.getChainId()}`);

const status = await client.call({ to: KEY_STATUS, data: encodeFunctionData({ abi: ABI, functionName: "pqcKeyStatus", args: [account] }) });
if (!status.data || status.data === "0x") throw new Error("pqcKeyStatus answered with empty data: the precompile is inactive");
const [registered, algorithmId, pubkey, possessionProven] = decodeFunctionResult({ abi: ABI, functionName: "pqcKeyStatus", data: status.data });
console.log(`pqcKeyStatus(${account}): registered=${registered} algorithmId=${algorithmId} pubkey=${(pubkey.length - 2) / 2} bytes possessionProven=${possessionProven}`);

const verify = await client.call({ to: VERIFY, data: encodeFunctionData({ abi: ABI, functionName: "pqcVerify", args: [pubkey, "0x00", "0x00"] }) });
if (!verify.data || verify.data === "0x") throw new Error("pqcVerify answered with empty data: the precompile is inactive");
console.log(`pqcVerify(registered key, 1-byte signature, 1-byte message): ${decodeFunctionResult({ abi: ABI, functionName: "pqcVerify", data: verify.data })}`);
