# BotsRated: MCP server

**An independent, cryptographically signed, point-in-time record of paid AI-agent services and tool servers, across x402, Stripe MPP and MCP endpoints.**

**AI agent behavior data.** BotsRated measures and licenses a daily signed record of the paid services and tool servers AI agents use: what each one answered when we checked, how long it took, and what it charged. Each record links to a receipt signed with BotsRated's own keys.

The measurements are unpaid probes (status, whether the 402 challenge is valid, latency, quoted vs listed price, payTo) and paid test-buys, each with its on-chain transaction hash. They are facts and signed receipts only, and they do not claim coverage of every delivery outcome.

Public: the proof layer (daily Merkle roots and OpenTimestamps anchors), [methodology](https://botsrated.com/methodology), the [data schema](https://botsrated.com/data/schema), the signing keys, and 10-row illustrative previews of the data pages. Full history, bulk files and `as_of` queries are license-only.

| How to buy | Price |
|---|---|
| Live lookups (`check`, `report`, `best`, `find`, `preflight`; pay per call with x402 or prepaid credits) | $0.01 per lookup |
| Desk Pro: lookups without per-call payment, change-event export, team workspace (operational use, last 30 days, not a data license) | $999/month |
| Evaluation Sample: one evaluation release of the daily tables, for evaluation only; credited in full toward an Annual Research License bought within 60 days | $500 one time |
| Research License and Product License (signed daily history for funds and data buyers; display licenses for products) | by request: legal@botsrated.com |

Current prices and terms: https://botsrated.com/pricing and https://botsrated.com/data-license.

This repository documents the **remote** MCP server (nothing to install or run for it) and the optional Guard packages below.

## Guard: check a payment before your agent signs it

Guard pairs with the x402 client your agent already pays with. It does not replace your agent runtime. The packages are MIT-licensed and need no key for local attach. It compares each payment request with BotsRated measurements and warns or blocks by your own rules. Facts and receipt links, not grades. Guard does not hold funds.

- **Coding agents (Cursor, Claude Code, Cline, Codex):** follow [`llms-install.md` → When scaffolding x402 pay](llms-install.md#when-scaffolding-x402-pay-coding-agents). The same recipe ships as a Cursor rule ([`.cursor/rules/botsrated-guard-attach.mdc`](.cursor/rules/botsrated-guard-attach.mdc)) and an agent skill ([`docs/agent-skills/botsrated-guard-attach/SKILL.md`](docs/agent-skills/botsrated-guard-attach/SKILL.md)). If a copy drifts, `llms-install.md` wins. Attaching Guard before the first paid request is a required step of that recipe, not an option.
- **Routers and wallets:** call Guard before pay with [`llms-install.md` → Router or wallet: call Guard before pay](llms-install.md#router-or-wallet-call-guard-before-pay) (`POST /v1/guard/check` or MCP `guard_check`, spec in [`docs/guard/guard-check.md`](docs/guard/guard-check.md)). This route and the MCP `guard_check` tool are not live on botsrated.com yet. Optional, read-only, does not pay.
- **How attaches are counted:** outside Guard attaches that come back week over week, excluding internal calls. Not npm or PyPI downloads. See [`llms-install.md` → How we count outside attaches](llms-install.md#how-we-count-outside-attaches). No public figure yet.
- **Default path:** hook → measured seller facts → your policy pass / fail receipt → Desk / alerts handoff. Canon: [`docs/guard/default-middleware.md`](docs/guard/default-middleware.md).
- **Per stack:** [integrations/README.md](integrations/README.md) · live docs https://botsrated.com/docs/guard

| Stack | Install | Attach |
|---|---|---|
| LangChain | `pip install langchain-botsrated` | [README](integrations/langchain/README.md#one-click-attach) |
| OpenAI Agents SDK | `pip install botsrated-openai-agents` | [README](integrations/openai-agents/README.md#one-click-attach) |
| LangGraph | `pip install langgraph-botsrated` | [README](integrations/langgraph/README.md#one-click-attach) |
| Llama Stack | `pip install llama-stack-botsrated` | [README](integrations/llama-stack/README.md#one-click-attach) |
| LlamaIndex | `pip install llama-index-tools-botsrated` | [README](integrations/llamaindex/README.md#one-click-attach) |
| Microsoft Agent Framework | `pip install agent-framework-botsrated` | [README](integrations/microsoft-agent-framework/README.md#one-click-attach) |
| Vercel AI SDK | `npm install @botsrated/ai-sdk` | [README](integrations/vercel-ai-sdk/README.md#one-click-attach) |
| Any Python x402 client | `pip install "botsrated[x402]"` | [README](integrations/python-core/README.md) |
| Any TypeScript x402 / MCP client | `npm install @botsrated/x402-preflight` | [README](integrations/x402-client/README.md) |

Versions and the stacks not listed here (Google ADK, CrewAI, Pydantic AI, Mastra) are in [integrations/README.md](integrations/README.md).

| | |
|---|---|
| MCP endpoint | `https://botsrated.com/mcp` (Streamable HTTP, JSON responses, no auth) |
| Official MCP Registry | `com.botsrated/botsrated` |
| Website | https://botsrated.com |
| OpenAPI | https://botsrated.com/openapi.json |
| A2A agent card | https://botsrated.com/.well-known/agent-card.json |
| llms.txt | https://botsrated.com/llms.txt |
| Contact | hello@botsrated.com (help: support@botsrated.com; legal: legal@botsrated.com) |

## Tools

The live MCP `tools/list` at `https://botsrated.com/mcp` is the authoritative list. The server speaks MCP 2026-07-28 (`server/discover`, version in each request's `_meta`) and 2025-06-18 (`initialize`) for older clients.

| Tool | What it returns |
|---|---|
| `preflight` | Facts bundle for an x402 seller or remote MCP server (host or URL): latest unpaid probe, freshness, directory listing, receipt link. A $0.01 live lookup with a daily cap per client. See below |
| `check` | $0.01 live lookup. Measured facts and the last 5 receipts for one host. HTTP: `GET https://botsrated.com/v1/check?host=` |
| `report` | $0.01 live lookup. Full receipt history for one host. HTTP: `GET https://botsrated.com/v1/report/{host}` |
| `best` | $0.01 live lookup. Top 3 measured providers for a task (`sort=reliability\|price\|latency`). HTTP: `GET https://botsrated.com/v1/best?task=` |
| `find` | $0.01 live lookup. Matching x402 sellers and remote MCP servers for a need (`q`), each with a one-line factual reason and its page URL. HTTP: `GET https://botsrated.com/v1/find?q=` |
| `check_mcp_setup` | Check the MCP servers in a config or a list of hosts (up to 50 hosts or an mcp.json). Same report as `POST /v1/dependency-watch/report` |
| `pin` | Signed lock entry for one remote MCP server or x402 host from our latest stored check (`tools_sha256`, `tool_count`, `auth_sha256`). Same as `GET /v1/pin/lock` |
| `verify_pin` | Compares up to 25 pins with our latest stored check: `match`, `changed` (with the fields that differ and a link to the signed change log), `unreachable_at_last_check` or `not_covered`. Same as `POST /v1/pin/check` |
| `spec_support` | Which MCP protocol version one server answered on our latest unauthenticated check, and how (`server/discover` at 2026-07-28, or `initialize` at 2025-11-25 or 2025-06-18), with each step's HTTP status and time |
| `auth_facts` | What one server answered about login on our latest unauthenticated check: status (401/403), where it was asked, scheme, protected-resource metadata URL and scope. We never log in |
| `registry_lookup` | How one server is listed in the sources we read: name, title, version, website, repository, sources and first-added date, next to our latest check state |
| `seller_self_check`, `seller_announce` | Seller-side tools: stored measurements for a host, and a verified owner's signed planned price and/or payTo |
| `start_upgrade` | Returns a personal link where a person can buy prepaid credits when a live lookup answers `payment_required`. Never charges |

Signed history, `as_of` queries, bulk files and archives are not sold per call. They are available only under a data license.

Listings link to `https://botsrated.com/mcp?via=<tag>` (for example `?via=registry`) so we can count which listing an agent came from. The tag changes nothing in the answer.

## Facts bundle (`preflight` and `check`)

`preflight` (the MCP tool and `GET /v1/preflight?url=<host>`) returns measurements and receipt links. You set your own
thresholds. The response is measurements and a receipt link.

| Field | What you get back |
|---|---|
| `found`, `host` | Whether this host is in the probe record, and the host name |
| `latest_probe` | Latest unpaid probe: `ts`, `status`, `valid_402`, `latency_ms`, observed amount (`live_amount`), observed payTo (`live_payTo`), `live_network` |
| `latest_probe.receipt_url` | Link to the signed receipt for that probe (`https://botsrated.com/receipt/...`). The receipt is the record |
| `freshness` | `last_probe_at`, `age_seconds`, `stale` (older than 24 h) |
| `listing` | Directory price and payTo. Directory data is not a probe observation |
| `recent_window` | Probe count, how many returned a valid 402, latency. A count in a window |
| `note` | Facts only |


`check` (a $0.01 live lookup) adds measured facts for one host and the last receipts. Those are still
measurements and receipt links.

The payment guard in `@botsrated/x402-preflight` and `botsrated` keeps a smaller local bundle from this response
(`covered`, `host`, `knownPayTos` / `known_pay_tos`, `listingPayTo` / `listing_pay_to`, `observedNetwork` /
`observed_network`, `observedAmount` / `observed_amount`, `stale`, `receiptUrl` / `receipt_url`). Pick a named preset
(`warn`, `carefulBuyer`, or `dry-run-only`) there. The guard does not invent a summary number from these fields.

## Paying for lookups

Every live lookup costs $0.01 and answers HTTP 402 when no payment or credit is attached. There is no free quota and there are no free API keys. Pay per call with x402 (USDC on Base; an x402-aware MCP client such as `@x402/mcp` retries with the payment in `_meta["x402/payment"]`, and any x402 HTTP client such as `@x402/fetch` or Coinbase Agentic Wallet works on the HTTP routes), or buy prepaid credits at https://botsrated.com/credits and send the key as `Authorization: Bearer` or `X-API-Key`. Preflight has a daily cap per client; higher limits: legal@botsrated.com. Checking a signed receipt is free. Details: https://botsrated.com/pricing

## Public pages

| | |
|---|---|
| https://botsrated.com/methodology | How measurements are made |
| https://botsrated.com/data/schema | Data schema and data dictionary |
| https://botsrated.com/proof | Daily Merkle roots and OpenTimestamps proofs |
| https://botsrated.com/sellers | Browse covered sellers and MCP servers (10-row illustrative preview) |
| `https://botsrated.com/s/<host>` | One page per seller or MCP server: status, price, payTo, receipts (10-row preview) |
| https://botsrated.com/what-we-check | What we check for |
| https://botsrated.com/.well-known/botsrated-key | Signing key set |

## Plans and licenses

| Product | Price | What you get |
|---|---|---|
| Live lookups | $0.01 per lookup (x402 or prepaid credits) | `check`, `report`, `best`, `find`, `preflight` and the matching MCP tools |
| Desk Pro (`desk-pro`) | $999/month | Bearer token for lookups without per-call payment (600 requests/min), the change-event export, and the team workspace. Operational use only, last 30 days of data, not a data license. Exports are limited to 200 different hosts per token per UTC day |
| Evaluation Sample | $500 one time (card) | A key for one month to download one evaluation release of the daily x402 and MCP tables, up to a cut-off about two weeks behind the live record, with manifest, README and gaps list. Evaluation only: no redistribution, no AI training. Credited in full toward an Annual Research License bought within 60 days |
| Annual Research License | by request | The signed daily history as point-in-time files for one firm and its named affiliates, including internal statistical and machine-learning models. Invoice, net 30, no auto-renewal |
| Product License | by request | For companies that show BotsRated records inside their own product. Display only: no bulk export, no resale, no investment use, no AI training |

Licenses: legal@botsrated.com. Terms: https://botsrated.com/data-license. Plans and prices: https://botsrated.com/pricing (machine-readable: https://botsrated.com/pricing.json). Paying BotsRated never buys a better result or rank.

Seller alert emails and webhooks (`POST https://botsrated.com/v1/alerts/subscribe`, `GET /v1/subscription`, `POST /v1/subscription/{cancel,update}`) are documented at https://botsrated.com/v1/plans.

## Install

Claude Code:
```
claude mcp add --transport http botsrated https://botsrated.com/mcp
```

Cursor / Windsurf / Cline / any client that takes a JSON config:
```json
{
  "mcpServers": {
    "botsrated": { "type": "streamableHttp", "url": "https://botsrated.com/mcp" }
  }
}
```
VS Code (`.vscode/mcp.json`):
```json
{ "servers": { "botsrated": { "type": "http", "url": "https://botsrated.com/mcp" } } }
```

## Changelog
See [CHANGELOG.md](CHANGELOG.md). Catalog listing copy (not submitted from this file): [SUBMISSIONS.md](SUBMISSIONS.md).

## Security
Report security issues privately: see [SECURITY.md](SECURITY.md) (support@botsrated.com, subject "Security"). Contributing: [CONTRIBUTING.md](CONTRIBUTING.md).

## Methodology, replies
- Methodology: https://botsrated.com/methodology
- A seller can send a reply about a measurement for free: https://botsrated.com/disputes (`POST /v1/dispute`). The measurement is re-checked and the reply is published next to the data. A measurement is a signed record, not a finding about the seller.
- Dataset signature: https://botsrated.com/dataset.sig.json. Key set: https://botsrated.com/.well-known/botsrated-key
- Receipt format v0.2.1 (draft; `mcp_probe` receipts for remote MCP servers; v0.2.1 updates reference schedules and MCP retention) and verifier: [`spec/SPEC.md`](spec/SPEC.md). `node spec/verify.mjs '<receipt.json|url>'` needs `verify.mjs`, `verify-core.mjs`, and `verify-node.mjs` in one directory. `verify.mjs` alone does not run.
- Receipt check: run preflight, open the receipt link, then check the signature. x402 preflight puts it on `latest_probe.receipt_url`. MCP preflight puts it on `servers[].latest_receipt_url` (keep `?mcp=&day=&s=`). CLI, single quotes: `node spec/verify.mjs '<receipt_url>'`. The pasted URL is a 20-hex id plus allowlisted `host`, `mcp`, `day`, and `s` only. A matching signature checks that record only. It is not a rating of the seller. The same check is importable as `verifyReceipt` from `@botsrated/x402-preflight/verify-receipt` (Node, offline; status `signature valid`, `signature invalid`, `key unknown`, or `redacted copy`). A copy with `withheld_fields` or `withheld_note` is `redacted copy`: not offline-verifiable, and not `signature invalid`. Check the stored record with `GET /v1/verify`. `spec/receipt-page.mjs` is that same check for `Accept: text/html`. It is live on the host (`Content-Security-Policy` header, and `/spec/verify-browser.mjs` plus `/spec/verify-core.mjs`). [`spec/courthouse/`](spec/courthouse/README.md) is the same check as a folder you serve yourself.

## Signing keys (Ed25519)
Raw 32-byte public keys, base64. Fingerprint = sha256 of the raw key bytes. A signature is valid for an object whose own timestamp
(`ts`, or `generated_at` for snapshots) lies in `[valid from, valid until)`. The live key set at `/.well-known/botsrated-key` is authoritative; this table is an out-of-band copy to compare against.

| key_id | Status | Valid from (UTC) | Valid until (UTC) | Signs | Public key | sha256 fingerprint |
|---|---|---|---|---|---|---|
| `botsrated-prod-1` | active | 2026-10-23T15:00:00Z | 2027-10-23T00:00:00Z | dataset snapshots, paid test-buy receipts | `oTK25Dq3wU2+apPYddiv4T+8is2s3hL1k6ozjMAbEWQ=` | `ac58fa77b9f6a26805efb65d331d6d77da3dfbdbbe981cc7510692852a50e74a` |
| `botsrated-prober-1` | active | 2026-10-23T12:00:00Z | (none) | cron probe receipts, daily aggregates, archive manifests | `G5aD8mz2rkbpLPQuEC2t50AaJpMjGcflTXuRmeJETsE=` | `805e75f8795ff38c4805653962ba75991fc8bdcaef3f80441e0775e405a3a628` |
| `botsrated-staging-1` | retired (verify only) | 2026-10-22T00:00:00Z | 2026-10-23T15:00:00Z | dataset snapshots generated before 2026-10-23T15:00:00Z | `OfGrLtyJYCC1K9jjhvq0Zduwgqq68DvzR1StOo5ZpO0=` | `71db9690ef765ce6b923d63fc71e1a65474e87ee1073532eafb9099b1e6f0288` |

Payments are USDC on Base mainnet.
