import { encodeAbiParameters, keccak256, stringToHex, toHex, type Address, type Hex } from "viem";

/** Where QoreChain puts its post-quantum precompiles. */
export const PQC_VERIFY_ADDRESS: Address = "0x0000000000000000000000000000000000000a01";
export const PQC_KEY_STATUS_ADDRESS: Address = "0x0000000000000000000000000000000000000a02";

const ML_DSA_87_KEY_BYTES = 2592;
const ML_DSA_87_SIGNATURE_BYTES = 4627;

interface Provider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
}
interface Artifacts {
  readArtifact(name: string): Promise<{ deployedBytecode: string }>;
}
interface Writer {
  writeContract(args: { address: Address; abi: readonly unknown[]; functionName: string; args?: readonly unknown[] }): Promise<Hex>;
}

const verifyAbi = [{ type: "function", name: "accept", stateMutability: "nonpayable", inputs: [{ name: "digest", type: "bytes32" }], outputs: [] }] as const;
const statusAbi = [
  {
    type: "function",
    name: "set",
    stateMutability: "nonpayable",
    inputs: [
      { name: "account", type: "address" },
      { name: "registered", type: "bool" },
      { name: "algorithmId", type: "uint8" },
      { name: "pubkey", type: "bytes" },
      { name: "possessionProven", type: "bool" },
    ],
    outputs: [],
  },
] as const;

/** Puts the two test doubles where the precompiles live, so contracts can call them in Hardhat's simulated chain. */
export async function installPqcDoubles(provider: Provider, artifacts: Artifacts): Promise<void> {
  for (const [name, address] of [["PqcVerifyDouble", PQC_VERIFY_ADDRESS], ["PqcKeyStatusDouble", PQC_KEY_STATUS_ADDRESS]] as const) {
    const { deployedBytecode } = await artifacts.readArtifact(name);
    if (!deployedBytecode || deployedBytecode === "0x") throw new Error(`${name} has no runtime code.`);
    await provider.request({ method: "hardhat_setCode", params: [address, deployedBytecode] });
  }
}

/**
 * A test account with an ML-DSA-87-shaped key. `sign` makes a signature-shaped value for a text and
 * tells the verify double to accept exactly that (key, signature, message) triple, as the chain's
 * signature check would for a real signature; the real check is run live by `check:precompiles`.
 */
export async function createTestSigner(args: { writer: Writer; signer: Address; seed?: Uint8Array }) {
  const { writer, signer } = args;
  const seed = args.seed ?? new Uint8Array(32).fill(7);
  const pubkey = toHex(new Uint8Array(ML_DSA_87_KEY_BYTES).map((_, i) => seed[i % seed.length]!));
  const status = { registered: true, algorithmId: 1, possessionProven: true };
  const publish = () =>
    writer.writeContract({
      address: PQC_KEY_STATUS_ADDRESS,
      abi: statusAbi,
      functionName: "set",
      args: [signer, status.registered, status.algorithmId, pubkey, status.possessionProven],
    });
  await publish();

  let counter = 0;
  return {
    pubkey,
    async setStatus(change: Partial<typeof status>) {
      Object.assign(status, change);
      await publish();
    },
    async sign(cosmosChainId: string, text: string): Promise<{ signatureHex: Hex }> {
      const signature = toHex(new Uint8Array(ML_DSA_87_SIGNATURE_BYTES).map((_, i) => (seed[i % seed.length]! + i + counter) & 0xff));
      counter += 1;
      const message = stringToHex(`qorechain-msg-v1|${cosmosChainId}|${text}`);
      const digest = keccak256(encodeAbiParameters([{ type: "bytes" }, { type: "bytes" }, { type: "bytes" }], [pubkey, signature, message]));
      await writer.writeContract({ address: PQC_VERIFY_ADDRESS, abi: verifyAbi, functionName: "accept", args: [digest] });
      return { signatureHex: signature };
    },
  };
}
