import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Address, Hex } from "viem";

import { exceptionText, pauseText } from "../src/features/ngo/exceptionText.js";
import { registrationText } from "../src/features/officer/registrationText.js";
import { sessionText } from "../src/features/session/useSession.js";

const vectors = JSON.parse(readFileSync(new URL("../../contracts/test/vectors/texts.json", import.meta.url), "utf8")) as {
  vectors: { name: string; contract: Address; fields: Record<string, string>; expected: string }[];
};
const v = (name: string) => vectors.vectors.find((x) => x.name === name)!;

describe("signed texts match the shared vectors", () => {
  it("registration", () => {
    const { contract, fields, expected } = v("registration");
    expect(registrationText(contract, fields.officer as Address, fields.household as Address, fields.idHash as Hex, BigInt(fields.nonce), BigInt(fields.expiry))).toBe(expected);
  });

  it("exception", () => {
    const { contract, fields, expected } = v("exception");
    expect(exceptionText(contract, fields.household as Address, BigInt(fields.amount), BigInt(fields.nonce), BigInt(fields.expiry))).toBe(expected);
  });

  it("pause and resume", () => {
    for (const name of ["pause", "resume"]) {
      const { contract, fields, expected } = v(name);
      expect(pauseText(contract, fields.paused === "1", BigInt(fields.nonce), BigInt(fields.expiry))).toBe(expected);
    }
  });

  it("session", () => {
    const { contract, fields, expected } = v("session");
    expect(sessionText(contract, fields.household as Address, BigInt(fields.nonce), BigInt(fields.expiry))).toBe(expected);
  });
});
