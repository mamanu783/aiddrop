import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { addPayer, readSecrets } from "../src/secretsFile.js";

const SEED = "ab".repeat(32);
const AGENT_WORDS = "agent agent agent agent agent agent agent agent agent agent agent agent";
const dir = () => mkdtempSync(join(tmpdir(), "aiddrop-secrets-"));

describe("the secrets file", () => {
  it("never puts any of its own text in an error", () => {
    const path = join(dir(), "agent-secrets.json");
    writeFileSync(path, `{"agentKeySeed": "${SEED}", "agentMnemonic": "${AGENT_WORDS}" oops`, { mode: 0o600 });
    assert.throws(() => readSecrets(path), (err: Error) => !err.message.includes(SEED) && !err.message.includes("agent agent") && /not an AidDrop secrets file/.test(err.message));
  });

  it("adds a payer to a first-version file and keeps the agent's key and account", () => {
    const path = join(dir(), "agent-secrets.json");
    writeFileSync(path, JSON.stringify({ version: 1, network: "qorechain-diana", agentKeySeed: SEED, agentMnemonic: AGENT_WORDS }), { mode: 0o600 });
    assert.throws(() => readSecrets(path), /no payer account/);
    const upgraded = addPayer("payer payer payer payer payer payer payer payer payer payer payer payer", path);
    assert.equal(upgraded.agentKeySeed, SEED);
    assert.equal(upgraded.agentMnemonic, AGENT_WORDS);
    assert.equal(readSecrets(path).version, 2);
    assert.equal(statSync(path).mode & 0o777, 0o600);
    assert.ok(readFileSync(path, "utf8").includes("payerMnemonic"));
  });

  it("refuses to read a file other users can read", () => {
    const path = join(dir(), "agent-secrets.json");
    writeFileSync(path, "{}", { mode: 0o644 });
    assert.throws(() => readSecrets(path), /can be read by other users/);
  });
});
