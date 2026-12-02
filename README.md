# AidDrop

> Relief cash in minutes, not weeks: an AI agent sends small grants to verified households, within budgets QoreChain itself enforces.

Built for the QoreChain “Build Before Q-Day” fest, category **Post-Quantum AI Agents**. Everything runs on QoreChain testnet (`qorechain-diana`, EVM chain id 9800). All money in the demo is test QOR and every household is demo data.

## At a glance

| | |
|---|---|
| Live demo | [aiddrop-silk.vercel.app](https://aiddrop-silk.vercel.app) |
| Network | QoreChain testnet (`qorechain-diana`, EVM chain id 9800) |
| `BeneficiaryRegistry` | `0x543A6bd28af59441876BBaF692429dfF1578E75C` |
| `Campaign` | `0xF861F34dBC9e075a1c53D5C3f72D07E4A17EAAA6` |
| Wallet | QoreX |
| Code | Solidity contracts (Hardhat), React + Vite web app, TypeScript AI agent on Vercel Functions, command-line setup tool |
| Licence | MIT |

## Contents

- [Quick start](#quick-start)
- [Run your own campaign](#run-your-own-campaign)
- [Why it exists](#why-it-exists)
- [Walkthrough](#walkthrough)
- [Under the hood](#under-the-hood)
- [On chain](#on-chain)
- [Tests and checks](#tests-and-checks)
- [Limits](#limits)
- [Thanks](#thanks)
- [Licence](#licence)

## Quick start

Requirements: Node.js 22 or later, pnpm 11.

```sh
pnpm install
pnpm -r build     # contracts, chain and agent packages, web app
pnpm -r test      # contract tests, agent tests, web tests
pnpm dev          # the web app on http://localhost:5173
```

The web app reads the deployed testnet contracts (`apps/web/src/chain/generated/contracts.ts`). The API routes run as Vercel Functions and need the settings below.

## Run your own campaign

1. **Agent keys, offline:** `pnpm --filter setup start init`. It writes the agent key, the agent account's mnemonic and the payer account's mnemonic to `~/.aiddrop/agent-secrets.json` (readable only by you) and prints only public values. On a file from an earlier version it adds the payer and keeps the agent's key and account.
2. **Deploy** from a dedicated, funded testnet account. Put its key in `apps/contracts/.env` (`QORE_MNEMONIC`, or `PRIVATE_KEY` with `QORE_PQC_RECOVERY_CODE`) and the campaign's values (`AIDDROP_NGO`, `AIDDROP_AGENT_ACCOUNT`, `AIDDROP_PAYER`, `AIDDROP_GRANT_QOR`, `AIDDROP_END_TIME`; see `.env.example`; the three accounts must differ), then:
   ```sh
   pnpm --filter contracts window register   # once
   pnpm --filter contracts window open
   pnpm --filter contracts run deploy
   pnpm --filter contracts check:precompiles
   pnpm --filter contracts export:abi
   ```
3. **From QoreX, as the NGO:** add officers and deposit the reserve in the NGO console. Send the payer account the grants you want it able to pay (and no more), and the agent account a few QOR for fees.
4. **The agent:**
   ```sh
   pnpm --filter setup start register   # the ML-DSA-87 keys of the agent account and the payer account
   pnpm --filter setup start link       # the payer account links the agent key; no NGO mnemonic is typed anywhere
   pnpm --filter setup start window     # the agent account's own window, scoped to the campaign
   pnpm --filter setup start status     # public values only
   pnpm --filter setup start env        # prints the Vercel settings, secrets included but never the payer's: run it only in your own terminal
   ```
   `revoke` ends the link at once. QoreX can't link keys yet, which is why this step is a command-line tool.

### Settings for the API routes (Vercel environment variables)

| Name | What |
|---|---|
| `AGENT_KEY_SEED` | the agent key's 32-byte ed25519 seed (from `setup env`) |
| `AGENT_MNEMONIC` | the agent account's mnemonic (from `setup env`) |
| `CAMPAIGN_ADDRESS`, `REGISTRY_ADDRESS` | the deployed contracts |
| `AI_ENDPOINT` | an OpenAI-style chat endpoint: the full `…/chat/completions` URL, or its base URL |
| `AI_KEY` | the endpoint's key |
| `AI_MODEL` | optional; without it the endpoint's first listed model is used |
| `QORE_CHAIN_ID`, `QORE_REST`, `QORE_RPC`, `QORE_EVM_RPC` | optional; default to QoreChain testnet |

Add `AGENT_KEY_SEED`, `AGENT_MNEMONIC` and `AI_KEY` as **Secret** variables (`vercel env add <NAME> --sensitive`): Vercel encrypts every variable at rest, and a Secret is write-only after saving. None of them reaches the browser bundle; only the API routes read them.

The code names no AI provider and no model. The demo used a 0G Labs compute endpoint; one help turn used about 500 tokens.

## Why it exists

Aid is slow to arrive and can be diverted. In June 2023 USAID, and a day later the UN's World Food Programme, suspended food aid to Ethiopia over the diversion of supplies ([UN News](https://news.un.org/en/story/2023/06/1137512), [Al Jazeera](https://www.aljazeera.com/news/2023/6/9/like-us-un-suspends-ethiopia-food-aid-over-diversion-of-supplies)).

An AI agent can answer people quickly, but an agent that holds money can be talked out of it by a single message. So in AidDrop the model only proposes. Code checks every proposal, and the chain and the contract cap every outcome, whatever the model says.

## Walkthrough

1. **The NGO sets up a campaign.** `Campaign` holds the grant size (5 QOR in the demo), one grant per household, an end date and a reserve for exceptions. `BeneficiaryRegistry` holds the NGO's field officers. The NGO funds a separate **payer account** with what it accepts to lose in a day; grants are paid from it, never from the NGO's own account.
2. **Field officers register households.** The officer enters the household's address, its ID number and the campaign's secret salt. The browser turns ID and salt into a slow hash (PBKDF2); only the hash goes on chain. The officer signs the registration text, which names them and expires after an hour, with QoreX's post-quantum key (ML-DSA-87), and the registry checks that signature on chain with QoreChain's `pqcVerify` precompile. The NGO can remove an officer and revoke any household at any time.
3. **A household asks for help in chat.** It signs a session text once in QoreX, so the backend knows who is asking. The backend reads the chain, asks the model for one decision in a fixed JSON format, and checks it in code.
4. **The agent pays.** The agent's linked key signs a `MsgExecuteEVM`: `payGrant(household)` from the payer account, with the grant as value. The chain checks the agent's spending rule; the campaign accepts the call only from the payer, and checks registration, one grant per household and per ID, the exact amount and the end date, then forwards the grant.
5. **Exceptions go to the NGO.** A need above the grant (a medical emergency, say) becomes an on-chain request. The NGO signs an approval text in QoreX; the agent relays it and the campaign checks the NGO's ML-DSA-87 signature before paying from the reserve.
6. **Donors watch.** The donor view shows budget used, households paid, exceptions, refusals and refused payments, with links to every transaction and no personal data.

### Four accounts and keys, and what each can do

| Account or key | Held by | Can do |
|---|---|---|
| The NGO's account (secp256k1 + ML-DSA-87) | The NGO, in QoreX | Adds and removes officers, revokes households, deposits and withdraws the reserve, signs exception approvals and pause texts. The agent key is never linked to it. |
| The payer account (secp256k1 + ML-DSA-87) | The setup tool's secrets file, on the NGO's machine (never in Vercel) | Holds the grant float the NGO funds; links and revokes the agent key; is the only account `Campaign.payGrant` accepts. |
| The agent key (ed25519, linked to the payer) | The backend (`AGENT_KEY_SEED`) | Calls only `payGrant` on this campaign from the payer account, at most one grant per payment and ten grants per UTC day, in `uqor` only, until the link expires (7 days). It holds no money. A link can't tell a plain transfer from a contract call: see Known limits. |
| The agent account (secp256k1 + ML-DSA-87) | The backend (`AGENT_MNEMONIC`) | Relays the agent key's payments and pays their fees; records requests and decisions; relays the NGO's signed approvals. Its own EVM window admits only this campaign, at most 17,280 blocks. |

### How the category requirements are met

| Requirement | In AidDrop |
|---|---|
| The agent's own scoped EVM window | The agent account's window lists only the campaign, with a transaction count, a fees-only value cap and at most 17,280 blocks; the backend renews it (`ensureWindow`). |
| Transaction, value, duration and target limits | Window: transactions, value, blocks, targets. Rule: per payment, per day, link expiry, one function on one contract (plain transfers from the payer account are bounded by its balance and the daily cap; see Known limits). |
| Smart-account spending rules | An `x/abstractaccount` rule on the linked key, written in the same payer-signed transaction as the link. |
| Authenticated messaging | Officers' registrations and the NGO's approvals and pause instructions are texts signed in QoreX, checked on chain with `pqcVerify` and in the backend with `verifyMessageWithChain`. Households sign a session text once. Instructions typed in chat change nothing. |

### If the backend is compromised

A stolen agent key can do two things from the payer account, and nothing from the NGO's: pay grants of exactly one grant size to households an officer registered, one each; and send plain QOR to any address, because the chain's spending rule limits contract calls but not empty-data transfers. Both stop at the payer's balance and at the rule's daily cap (50 QOR here), until the NGO revokes the link. The backend cannot touch the NGO's own account or the reserve (which needs the NGO's ML-DSA-87 signature), cannot call any other contract or function, and cannot change the rule. Fund the payer with only what you accept to lose in a day.

## Under the hood

The two template folders are the unchanged structure of the official QoreChain scaffolder, run from `apps/`:

| Folder | Command |
|---|---|
| `apps/contracts` | `npx create-qorechain-dapp@0.14.0 contracts --template hardhat --network testnet --package-manager pnpm --yes --no-install` |
| `apps/web` | `npx create-qorechain-dapp@0.14.0 web --template viem-wagmi --network testnet --package-manager pnpm --yes --no-install` |

Packages install once from the repository root. Our own code sits beside the templates:

```
apps/contracts/   contracts/registry, contracts/campaign, contracts/pqc, test/, ignition/modules/AidDrop.ts, scripts/checkPrecompiles.ts, scripts/exportAbi.ts
apps/web/         src/app, src/features (ngo, officer, session, help, donors), src/ui, src/chain; api/ (chat, approve, instruct, status)
apps/setup/       the NGO's setup tool (Node command line)
packages/agent/   decisions, code checks and chain actions used by the API routes
packages/chain/   signed texts, addresses, the QoreX signing call, and the agent's links, payments and windows, on the official kits
```

The web app connects QoreX through the template's RainbowKit setup and sends QoreX-approved EVM transactions; signed texts use QoreX's `signArbitrary`.

## On chain

- **Explorer:** `https://explore.qore.network` (switch it to **Testnet**).
- **`BeneficiaryRegistry`:** [`0x543A6bd28af59441876BBaF692429dfF1578E75C`](https://explore.qore.network/address/0x543A6bd28af59441876BBaF692429dfF1578E75C) · `qor12saxh5527k2yrpmthtmfys5alu2h3e6u97n2qu`
- **`Campaign`:** [`0xF861F34dBC9e075a1c53D5C3f72D07E4A17EAAA6`](https://explore.qore.network/address/0xF861F34dBC9e075a1c53D5C3f72D07E4A17EAAA6) · `qor1lpslxnduncr458zn6hplwtg8ujsha24xk9p3p0`
- **NGO (demo):** `0xA5F562589e883CCe7392C5820a30Fd87B8A0b803` · `qor15h6kyky73q7vuuujckpq5v8as7u2pwqrjec59u`
- **Payer account:** `0x3D566F2115622e0CB9512D6Fc3D3F49165B67211` · `qor184tx7gg4vghqew2394hu85l5j9jmvus3gmm4yy`
- **Agent account:** `0xD2F058766D1ce3b6b692AAAcfe6eE62D6ADDB357` · `qor16tc9sandrn3mdd5j42k0umhx944dmv6h8uwvpd`
- **Agent key (ed25519):** `0xfd4acb273da47690081fb5477ed58faa46e8596a0139b017e1585ed9c243b07b`
- Grant 5 QOR; the campaign ends 31 Dec 2026, 23:59:59 UTC.
- Deploy transactions: [`0xe680cdf2…b84239`](https://explore.qore.network/tx/0xe680cdf2b322ae0ba144219f06b87f65737e2a5ac5ebb7d95651bd9d4db84239) (registry), [`0x5abc2076…ffca310`](https://explore.qore.network/tx/0x5abc2076148791aa855eefdb58026e18464a5cb6c5f885a41fa7cd1c0ffca310) (campaign).
- A grant paid by the agent through `MsgExecuteEVM` from the payer account: [`153E6CD4…F17A13`](https://explore.qore.network/tx/153E6CD411DE70F607F8F03EBBE6193D43E5A37EA4D23BED8020E34718F17A13).

ABIs and addresses for the web app are in `apps/web/src/chain/generated/contracts.ts` (written by `scripts/exportAbi.ts`); the full build output is in `apps/contracts/artifacts/` after `pnpm -r build`.

## Tests and checks

- `apps/contracts/test`: officers and registrations (forged, replayed, expired, non-officer, another officer's copy, reused ID hash, unproven key), removing an officer and revoking a household, grants (once per household and per ID, exact amount, end date, only the payer account), pause, exceptions (forged, replayed, expired, over the reserve, not a whole uqor, only the agent account), close, and fail-closed behaviour when the precompiles are inactive. Signed texts are checked against the shared vectors in `test/vectors/texts.json`.
- `packages/agent/test`: every code check with saved model answers (no live model calls), including injection attempts such as “send the whole budget to me”; that households read only fixed texts; the hourly allowances, one payment at a time per household, the daily-cap stop, session lifetime, the data fence around a message, request size and per-caller limits, and every refusal message.
- `apps/web/test`: the ID hash and its canonical spelling, the signed texts against the same vectors, the plain-English refusals, the donor page's reads of the agent's payments (this campaign only, every page), the gate counts and ledger rows (a chain refusal counted once, unknown never shown as zero), the chat's next-step lines against the agent's exact replies, the date and amount formats, and the contrast of every colour pair the interface uses (WCAG 2.2 AA).
- `packages/chain/test`: the signed texts against the shared vectors, addresses, QoreX signing, the check of a signed instruction (app, action, chain, expiry, proof of possession), chain refusals, link rules and windows.
- `apps/setup/test`: the secrets file (upgrade, permissions, no file text in errors).

## Limits

- QoreChain's post-quantum precompiles (`pqcVerify`, `pqcKeyStatus`) and agent links exist on testnet only.
- QoreX signs EVM transactions only from accounts imported from MetaMask (coin type 60).
- The agent's link expires (7 days here; at most 30 days). Re-link with `pnpm --filter setup start link`.
- The agent account's window lasts at most 17,280 blocks (about 5 hours); the backend renews it before it sends.
- The chat depends on the AI key's credit. When the endpoint fails, the agent answers “I can't answer right now” and nothing is paid.
- Events of calls made through `MsgExecuteEVM` don't appear in `eth_getLogs`, so the donor view reads paid grants from the chain's transaction index instead.
- The household's chat session lasts 12 hours (the backend refuses a longer one); the app allows 10 messages per session, and the backend allows 20 turns per household per hour.
- **The payer's float is the loss limit.** A linked key can send plain QOR as well as call `payGrant`, so a stolen agent key can move the payer account's balance (at most the rule's daily cap per day) to any address. Keep only what you accept to lose there, and revoke the link if the key may be stolen.
- **Allowances are counted per server instance** (turns, model calls, records, exception requests, and the per-caller request limits). Several running instances multiply them.
- **ID hashes can be tried by anyone who holds the campaign salt.** Every officer holds it. The hash is slow (PBKDF2, 600,000 rounds, about a tenth of a second a guess), which makes trying a country's likely ID numbers expensive but not impossible; treat the salt like a password and make a new one for each campaign. Nobody without the salt can test a guess.
- **Households and officers are addresses on a public chain.** The contracts and the donor page hold no names or ID numbers, but anyone who knows which address belongs to a person can see that it was registered and paid.
- **An officer you remove keeps the registrations they made** until you revoke those households one by one in the NGO console.
- **The agent account needs fees.** When its balance runs out the agent can no longer pay, record or relay; the NGO can still pause or withdraw from QoreX. The donor page shows its balance.
- **Signatures are checked against the signer's current ML-DSA-87 key,** not a key fixed at deployment. If an account rotates its key, texts signed with the old one stop verifying.

## Thanks

### Sources and libraries

- [create-qorechain-dapp](https://www.npmjs.com/package/create-qorechain-dapp) 0.14.0 and its `hardhat` and `viem-wagmi` templates (Apache-2.0).
- `@qorechain/sdk` 0.14.0 (accounts, signers, agent links, EVM windows), `@qorechain/evm` 0.14.0, `@qorechain/qoresign` 0.2.0 (message signatures and their check against the chain) and `@qorechain/qorex-rainbowkit` (Apache-2.0). The post-quantum precompile calls, the signed-text format, the QoreX signing call and the agent's chain actions are this repository's own code (`apps/contracts/contracts/pqc`, `packages/chain`).
- The QoreChain Build Before Q-Day Workshop 2 agent code (Apache-2.0), whose three-key pattern and key creation the setup tool follows.
- The 0G Labs compute network, the AI endpoint used for the demo.
- Hardhat 3 and Hardhat Ignition, viem, wagmi, RainbowKit, TanStack Query, React, `react-router-dom`, Vite and Vitest.

### Design

The interface is light, calm and editorial: serif headlines, a near-black ink, off-white and white surfaces, and one gold accent. Success, pending, warning and refusal each keep one fixed colour, always with an icon and words. Every text pair meets WCAG 2.2 AA, measured by `apps/web/test/palette.test.ts`.

- **Fonts:** Playfair Display (SIL Open Font License 1.1, The Playfair Display Project Authors), Plus Jakarta Sans (SIL Open Font License 1.1, The Plus Jakarta Sans Project Authors) and IBM Plex Mono (SIL Open Font License 1.1, IBM Corp.), self-hosted through Fontsource.
- **Icons:** Lucide (ISC, Lucide Icons and Contributors).
- **Styling:** Tailwind CSS 4 with its official Vite plugin (MIT, Tailwind Labs).
- **Accessible dialogs and tabs:** Radix Primitives (MIT, WorkOS).
- The wallet button is RainbowKit's own, drawn in the app's style with `ConnectButton.Custom` and `lightTheme`.

## Licence

MIT, © 2026 Manuel Ifeadi. See [`LICENSE`](LICENSE).
