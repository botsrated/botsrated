# Changelog

All notable changes to the packages in this repository. Each package has its own version; git tags are named
`<package>-v<version>` and each tag has a GitHub release.

## Unreleased

- Public footprint cleanup (docs and doc comments only, no guard behavior change; version bump to prepare a docs-only republish, publish is separate): `@botsrated/x402-preflight` 0.3.6 → 0.3.7 and `botsrated` 0.3.6 → 0.3.7 (version constant and version-pin tests follow). The root README, the package READMEs, the integration READMEs, `llms-install.md`, `SUBMISSIONS.md` and the Guard docs no longer describe the former free quota, free API keys, free tools, retired plans, and now describe live lookups at $0.01 each, Desk Pro at $999/month, the $500 Evaluation Sample and the Research and Product Licenses.
- Fix release, published 26 November 2026 (npm 04:24 UTC, PyPI 04:23 UTC; 25 November 10:24 PM CT npm, 10:23 PM CT PyPI): `@botsrated/x402-preflight` 0.3.5 → 0.3.6 and `botsrated` (Python) 0.3.5 → 0.3.6. Report price ceiling: `PAID_ROUTE_MAX_ATOMIC.report` 2000 → 10000 (TypeScript and Python), matching the published $0.01 report price (live since 25 November 2026); 0.3.5 refused every paid report quote above $0.002. Check and best stay at 10000 ($0.01). The README and docstrings now say report is $0.01. This release also carries the unpublished fixes that were labeled 0.3.7 on main (the version is 0.3.6 because 0.3.6 was never published). Guard now stops what it said it would stop: `guardAttach()` throws a `TypeError` at attach when the policy cannot be read (bad `id` or `version`, such as one with a space; bad `fail_mode`, `pay_to`, `networks`, `resource_hosts` or `max_amount_atomic`) instead of returning "no decision" and letting payments go ahead; policy `pay_to` accepts Solana base58 addresses (compared case-sensitively; EVM stays case-insensitive); and an x402 v1 quote's `maxAmountRequired` is read when `amount` is absent, so the amount cap applies (a quote that carries both with different values fails the amount rule). New exports: `customerPolicyProblems`, `assertCustomerPolicy`. Python: `PaymentGuardPolicy` and `GuardPolicy` raise `ValueError` on a rule value that cannot be read, and v1 `maxAmountRequired` is read when `amount` is absent (local price rules and the remote policy quote). Repro tests: `test/audit-1124-repro.test.ts`, `tests/test_audit_1124_repro.py`. The policy vector for a Solana payTo now echoes the address (verdict unchanged: fail on `pay_to`). Carries the SPEC §4.2 re-check (`first_attempt`) id rule in `vendor/verify-core.mjs`. Published through the trusted-publishing workflows after the owner's approval.
- CI: `spec/verify-anchor.test.mjs` now runs in the Receipt spec verifier job.
- Receipt id rule for re-checked probes (no package version bump, no publish): when the reference prober re-checks an unpaid probe once after a timeout or network error, it adds a `first_attempt` object after computing the id, so `spec/verify.mjs` printed `id_mismatch` (INVALID) for those correctly signed receipts. SPEC §4.2 now documents the re-check rule, and `spec/verify-core.mjs` (with its byte copies in `spec/courthouse/` and `integrations/x402-client/vendor/`) tries the id without `first_attempt` (and, on fast-tier receipts, also without `tier` and `confirms`) only after the full-body rule fails, only when `first_attempt` is an object, and only on a receipt with a per-receipt signature. The signature still covers every field, so a changed, added or removed `first_attempt` still fails. Examples: `spec/examples/unpaid-probe.retried.json`, `spec/examples/unpaid-probe.retried.fast-tier.json`. No receipt that passed before changes status.
- Version bump, published 24 November 2026 (npm 13:55 UTC, PyPI 13:52 UTC): `@botsrated/x402-preflight` 0.3.4 → 0.3.5 and `botsrated` 0.3.4 → 0.3.5. This release carries the audit fixes listed below (findings 1, 2, 3, 4, 9, 10, 11 and 17 step 1). Behavior changes for users: the paid-check ceiling is $0.01; a customer policy field that is present but unreadable fails instead of being skipped; Python `PaymentGuard` compares Solana payTo; a quote on a network not recorded for the host warns by default and blocks on strict; strict blocks a malformed Solana payTo; Python calls do not follow redirects; the policy token goes over https only. The package READMEs say "this README is for 0.3.5".
- Shared attach, step 1 (audit finding 17; no package version bump, no publish): `botsrated.attach` adds `attach_payment_guard` and `build_payment_guard` to the core package, so there is one copy of the code that nine framework packages each carry. The framework packages are not changed yet: they can import it only after a `botsrated` release that includes it. A core test fails if the nine copies' token handling drifts apart in the meantime.
- Repo cleanup (audit findings 8, 15 and 18; docs only, no code change, no publish): the internal working notes under `reports/` are removed from this public repo, `SECURITY.md` lists every package built here and no longer names an old version, and `docs/drafts/publish-npm.yml` says at the top that the copy in `.github/workflows/` is the one that runs.
- Worker stubs (audit findings 13 and 14; no package version bump, no publish, not deployed): `worker/src/guard_check.ts` refuses a `team_id` or `agent_id` that differs from a team- or agent-scoped token (403 `team_mismatch` / `agent_mismatch`; an org-level token may still name them), adds `measured_source` (`caller` or `none`) to the response because the stub builds chips from facts the caller sends, and refuses a body over 32,000 bytes before parsing it (413 `body_too_large`, counted in bytes). `worker/src/ledger.ts` stores and compares every timestamp at millisecond precision, so a value written as `...:00Z` no longer sorts after `...:00.500Z`. Rows already stored without milliseconds are not rewritten.
- Receipt check hardening (audit finding 11; no package version bump, no publish): `spec/verify-core.mjs` (and its byte copies in `spec/courthouse/` and `integrations/x402-client/vendor/`) looked the receipt's `sig.key_id` up in a plain object, so an id such as `constructor` or `__proto__` found an inherited property and the verifier threw instead of reporting `key unknown`. The lookup tables now have no prototype and list only entries with a string `key_id` and a string public key. A signature or key that is not valid base64, or not the right length, is now a failed signature check instead of a thrown error. No valid receipt changes status. `spec/verify.mjs`: the comment on the `--rpc` check now says what it checks (a USDC Transfer to `payTo` of the paid amount); the sender is not compared because the receipt's `payer` field is a description, not an address.
- Strict table (review decision after the finding 4 fix; no package version bump, no publish): `policies.strict` / `carefulBuyer` / `POLICIES["strict"]`, and the older `strictGuardPolicy` / `STRICT_GUARD_POLICY`, now block `payto_base58_format` (a Solana payTo that is not a base58 32-byte public key), the same way they block a Base payTo that is not a hex address. It was warn. The default table is unchanged (warn). The framework packages need no change: with `preset="strict"` or `"carefulBuyer"` they use the core strict table itself, and without a preset they keep the core default for this rule and for `network_not_observed` (warn).
- Check price fix (audit finding 1; no package version bump, no publish): the paid-check ceiling in `botsrated` and `@botsrated/x402-preflight` is 10000 atomic USDC ($0.01), the published `/v1/check` price. It was 1000 ($0.001), so the client refused the current quote with `terms_rejected` and paid checks failed after the free quota. `FREE_DAILY_QUOTA.check` is 5 (25 with a free API key); the server's `free_quota` block is still what counts. Docstrings and tool descriptions in `langchain-botsrated`, `llama-index-tools-botsrated` and `@botsrated/ai-sdk` say $0.01 and 5 free. A quote above 10000 is still refused. Report ($0.002) and best ($0.01) ceilings are unchanged. A release needs a version bump and Anton's OK.
- Customer policy follow-up (review of the finding 2 fix; no package version bump, no publish): a requirement that carries `payTo` and `pay_to` with different values now fails with `rule_hit: "pay_to"` even when the policy has no payTo rule. Before, that case was `unevaluable`, which continues on `fail_mode: "open"`. Values that differ only in letter case are still one value. One new case in `docs/guard/policy-vectors.json`.
- Customer policy fix (audit finding 2; no package version bump, no publish): `evaluateCustomerPolicy` in `@botsrated/x402-preflight` (used by `guardAttach` and the dark `POST /v1/guard/check` stub) returned `verdict: null` (`unevaluable`) whenever any field a rule reads was not in the expected form, before comparing any rule. On `fail_mode: "open"` (the default) the payment then continued. Now a field that is given but cannot satisfy its rule is a `fail` on that rule: an amount that is not an atomic string, a payTo that is not a 20-byte address or not on the list, `payTo` and `pay_to` with different values, a network that is not a string or not on the list, a `resource.url` that is not http(s), and a request host that differs from the `resource.url` host. Every rule that can be decided is decided before a missing field is reported. An absent field is still `unevaluable`, and `fail_mode` still decides that case. `failOpen` stays true. Seven new cases in `docs/guard/policy-vectors.json`; `docs/guard/fail-mode.md` says what counts as "cannot run".
- Python guard fix (audit finding 3; no package version bump, no publish): `guard_facts_from` and `evaluate_facts` in `botsrated` kept and compared only 20-byte hex payTos, so on a Solana network a payTo that the probes never recorded produced no `payto_not_observed` reason, under every rule table. They now follow `@botsrated/x402-preflight`: a base58 payTo recorded on a solana-family network is kept (exact case) and compared, preflight `quotes_by_network` is read into `GuardFacts.quotes_by_network` and the record for the request's network is the one compared, and a `rotating_per_request` payTo is reported as `payto_rotating` and not compared. A hex payTo is still compared when the request has no network. New shared cases in `integrations/fixtures/guard-facts-parity.json` run in both languages. All nine Python framework packages use this guard through `PaymentGuard`. The on-chain check stays Base USDC.
- Redirects and the policy token (audit findings 9 and 10; no package version bump, no publish): `BotsRatedClient` in `botsrated` now passes `follow_redirects=False` on its own preflight, quote and signed calls, so a caller-supplied `httpx.Client(follow_redirects=True)` cannot carry `PAYMENT-SIGNATURE` to another host (`@botsrated/x402-preflight` already used `redirect: "manual"`). In both packages a remote policy `base_url` / `baseUrl` must be `https://`; plain `http://` is accepted for `localhost`, `127.0.0.1` and `[::1]` only, because the policy check carries a bearer token. A plain-http policy URL on any other host now raises at configuration time. Also in `botsrated`: a preflight answer that is not a 2xx (a redirect, for example) now raises `http_error`; before, a 3xx was read as a covered host with no facts and cached. A 2xx body that is not a JSON object is read as an empty body instead of raising `AttributeError`.
- Network rule (audit finding 4; no package version bump, no publish): when BotsRated's probes recorded a host on one network and a quote arrives on another network with no record, the reason `network_not_observed` was info only under every rule table and the payTo was not compared, so a quote could move to another chain to skip the payTo rule. It is now a rule, `networkNotObserved` / `network_not_observed`, in both guards (`PaymentGuard` and the older pre-payment guard) and both packages: warn by default (the payment continues and the note is in the message), block on `policies.strict` / `carefulBuyer` / `strictGuardPolicy` / `STRICT_GUARD_POLICY`, and `allow` turns it off. A network listed in preflight `quotes_by_network` is compared with its own record and never matches this rule, so a seller on several recorded chains is not stopped. Also in `@botsrated/x402-preflight`: a 20-byte hex payTo is now compared when the quote has no `network` field or an unknown network name, as `botsrated` already did; before, that quote skipped the payTo comparison. Ten more shared cases in `integrations/fixtures/guard-facts-parity.json` (32 total), four of them for a Solana payTo in the wrong letter case: a base58 key is compared exact, so the same letters in another case are a different payTo.
- Docs-only republish (registry README status refresh, no code or guard behavior change): `@botsrated/x402-preflight` 0.3.3 → 0.3.4 and `botsrated` 0.3.3 → 0.3.4 (version constant and version-pin tests follow). `@botsrated/ai-sdk` 0.1.4 was already in the repo and had not been published; its Status line now names 0.1.4 instead of 0.1.3. Dependency pins stay `botsrated>=0.3.1,<0.4` and `@botsrated/x402-preflight` `^0.3.0`. Publish is separate.
- Receipt check fix (no package version bump, no publish): fast-tier unpaid probes made before 2026-11-12 (they carry `tier` or `confirms`) had those two fields added after the id was computed, so their id did not match and the receipt read `signature invalid`. `spec/verify-core.mjs` (and its byte copies in `spec/courthouse/` and `integrations/x402-client/vendor/`) now also accepts the id computed without `tier` and `confirms`, only for those receipts and only when the normal rule does not match. The signature still covers every field, so changing `tier` or `confirms` still fails. SPEC §4.2 documents the rule. New example `spec/examples/unpaid-probe.fast-tier.json` and tests. The reference prober now computes the id after adding those fields.
- Docs-only republish (registry README refresh, no code or guard behavior change): `@botsrated/x402-preflight` 0.3.2 → 0.3.3 and `botsrated` 0.3.2 → 0.3.3 (version constant and version-pin tests follow), `langchain-botsrated`, `llama-index-tools-botsrated`, and `agent-framework-botsrated` 0.1.5 → 0.1.6, and `@botsrated/ai-sdk` 0.1.4 (already in the repo; its only change since npm 0.1.3 outside docs is a code comment and test setup, neither of which changes the package). Each package README now names the version it ships in. Dependency pins stay `botsrated>=0.3.1,<0.4` and `@botsrated/x402-preflight` `^0.3.0`. Publish is separate.
- Receipt spec v0.3 (draft, no publish): `spec/SPEC.md` and `spec/receipt.schema.json` add optional `chain`, `quotes`, `facilitator_supported`, and `checks.solana_usdc` on unpaid probes. Ids, canonical JSON, and signatures are unchanged. Receipts without `chain` stay valid. EAS anchoring stays EVM/Base. Redacted-copy and courthouse text stays. Examples were not regenerated. No live SQL.
- Payment guard local facts (no package version bump, no publish): `@botsrated/x402-preflight` stays 0.3.1. `guardFactsFrom` / `evaluateFacts` read preflight `quotes_by_network` and compare a request with that network's record. x402 v1 names `base` and `solana` are known families for the format check and are not rewritten to CAIP-2. A base58 32-byte `payTo` on a solana-family network is included in `policyQuote` (exact case). Wedge pins stay `botsrated>=0.3.x,<0.4` and `@botsrated/x402-preflight` `^0.3.0`. `evaluatePayment` compares a 20-byte hex payTo on eip155, and a base58 payTo on solana against the payTos recorded for that network. A non-hex payTo on any other network, including a missing network, stays `payto_invalid`. The on-chain check stays Base USDC. The Desk hard rule `network_or_asset_not: true` (Base USDC only) is not in this repo and is not changed: a Solana quote remains blocked there under every preset. Going live needs the maintainer's sign-off.
- Site, not mounted and not deployed: unknown browser paths can return an HTML 404 (status 404) with links to Home, Guard (`/tools/payment-guard`), and Desk. `/v1`, `/mcp`, `/.well-known`, `/api`, `*.json`, and clients that ask for JSON keep the existing JSON error. The home hero can show one filled primary, Open Desk, with Attach Guard free still a button and Get change alerts still quiet. Funnel notes are request counts for entry, a completed useful check, and a paid settlement, split into outside, crawler, and internal. They are not unique people and are not divided into a rate. The count reuses the existing daily visit counter and is not run here. No package version bump.
- Receipt check (no package version bump, no publish): a served copy with `withheld_fields` or `withheld_note` is status `redacted copy`. `spec/verify.mjs` prints `REDACTED` and exits 3. It does not print `VALID`, `INVALID`, or `signature invalid`. The copy is not offline-verifiable. The signature covers the stored record; check that record with `GET /v1/verify`. The receipt page does not paste a `verify.mjs` command for that copy. A full signed example still prints `VALID`. Courthouse reports the same status. Legal redaction of `listed_amount`, `listed_payTo`, and `checks.*listing*` stays. `@botsrated/x402-preflight` stays 0.3.1.
- Guard package lane (no package version bump, no publish): `@botsrated/x402-preflight/verify-receipt` packs `vendor/verify-core.mjs` and `vendor/verify-node.mjs`, byte copies of `spec/verify-core.mjs` and `spec/verify-node.mjs`, and lists them in `files`. A clean install resolves the import inside the package. Status stays `signature valid`, `signature invalid`, or `key unknown`. A match is this record only. The call does not fetch. Version stays 0.3.1.
- Docs: copy-paste client halt sample on the existing `guardAttach` / `strictModeHalt()` helpers (`integrations/x402-client/examples/strict-mode-halt.ts`, `docs/guard/examples/strict-mode-halt.md`). The sample aborts when the measurement shows `payTo changed` or `probe failed`. Omit `haltOn` and chip halt stays off. It does not set `failOpen` and does not change `fail_mode`. No package version bump and no publish.
- Docs: core install step 3 no longer calls `strict` a PaymentGuard preset. Named presets are `warn`, `carefulBuyer`, and `dry-run-only`. Omit `preset` for advice only (that never stops a payment). `carefulBuyer` is the preset that stops an unobserved payTo. `policies.strict` / `POLICIES["strict"]` is that rule table, not a preset. `failOpen` stays true.
- Docs: the coding-agent recipe (`llms-install.md`, `.cursor/rules/botsrated-guard-attach.mdc`, `docs/agent-skills/botsrated-guard-attach/SKILL.md`) points at `docs/guard/copy-paste-attach.md` for the core JS, Python, and curl paste (curl does not attach) and points the chip-halt sample at `docs/guard/halt-policy.md`, `docs/guard/examples/strict-mode-halt.md`, and `integrations/x402-client/examples/strict-mode-halt.ts` (`strictModeHalt()` from `@botsrated/x402-preflight/guard-attach`; sample chips `payTo changed` and `probe failed`). Framework README One-click sections point at those pages. Pydantic AI and Mastra one-click pastes omit `preset`. No package version bump. `failOpen` stays true.
- Docs-truth 0.1.1: `google-adk-botsrated` and `crewai-botsrated` bump 0.1.0 → 0.1.1 so a republish refreshes the PyPI long_description. Install lines lead with `pip install google-adk-botsrated` / `pip install crewai-botsrated` and `attach_payment_guard`. Pair-with only; Google ADK and CrewAI stay the host runtime. Depends on `botsrated>=0.3.1,<0.4`. No guard behavior change. Publish is separate.
- `langchain-botsrated`, `llama-index-tools-botsrated`, and `agent-framework-botsrated` bump 0.1.4 → 0.1.5. Dependency pin is `botsrated>=0.3.1,<0.4` (`llama-index-tools-botsrated` and `agent-framework-botsrated` were `>=0.3.0`; `langchain-botsrated` already pinned `>=0.3.1`). `langchain-botsrated` and `agent-framework-botsrated` read `BOTSRATED_TOKEN` when `token` is omitted (explicit `token` wins). `llama-index-tools-botsrated` does not read that variable; pass `token=`. No other guard behavior change. Publish is separate.
- Guard package lane (no package version bump, no publish): `guardAttach({ haltOn })` or `strictModeHalt()` aborts on measured chips the customer lists (`payTo changed` and `probe failed` in the sample). Omit it and chip halt stays off. Policy verdicts and the policy-receipt body stay as they were. `failOpen` still defaults true. `verifyReceipt` is importable from `@botsrated/x402-preflight/verify-receipt` and calls `spec/verify-core.mjs` offline (`signature valid`, `signature invalid`, `key unknown`; this record only). Internal attach-retention shape is `docs/guard/attach-retention-internal.md` (same `callers_week` / `channel='guard'` count as “How we count outside attaches”; do not publish when the count is missing or not greater than 0). No site badge.
- Docs: `llms-install.md` adds “How we count outside attaches” at the end (outside the coding-agent recipe, so the Cursor rule and agent skill are unchanged). Counts distinct `callers_week` keys with `channel='guard'`, excluding `internal`, retained week over week. npm and PyPI download counts are not a success metric. No public retained-attach figure yet. README, CONTRIBUTING, and `docs/guard/default-middleware.md` add one pointer each. No package, default, route, or counter change.
- Docs: `llms-install.md` adds “Router or wallet: call Guard before pay” after “Optional” (outside the coding-agent recipe, so the Cursor rule and agent skill are unchanged). Copy-ready curl, TypeScript, and MCP `guard_check` snippets for a router or wallet to call Guard before it signs, pointing at `docs/guard/guard-check.md` and `docs/guard/default-middleware.md`. States the live route is dark unless `FEATURE_GUARD_CHECK` is the exact string `true`. README and CONTRIBUTING add one pointer each. No package, default, or route change. `failOpen` stays true.
- Docs: the coding-agent Guard attach recipe (`llms-install.md` section “When scaffolding x402 pay (coding agents)”, `.cursor/rules/botsrated-guard-attach.mdc`, `docs/agent-skills/botsrated-guard-attach/SKILL.md`) adds a “Required step: scaffold Guard before the first paid request” subsection (client → install → attach → first paid request, `@x402/mcp` row from the canon) and hard rule 7. The three copies stay byte-identical from the section heading down. README and CONTRIBUTING say the step is required and that recipe-originated attach measurement lands with Caller Convert (no counter today). No package, default, or route change. `failOpen` stays true.
- Docs: `docs/guard/default-middleware.md` defines the default Guard path (hook → measured seller facts → your policy pass / fail receipt → Desk / alerts handoff), using the `policy-receipt-v1` field names. `llms-install.md` leads with a pointer to it; the README, `integrations/README.md`, framework READMEs, `x402-client` README, Cursor rule, and agent skill each add one pointer line. No package, default, or route change. `failOpen` stays true.
- Docs: root README now opens with a Guard attach entry (per-stack install table, links to the `llms-install.md` coding-agent recipe, Cursor rule, and agent skill). `llms-install.md` and each framework README point coding agents to that recipe. No package or runtime change.
- Desk Guard docs and stubs (no package version bump, no live mount): `docs/guard/policy-receipt-v1.md` plus schema, `docs/guard/fail-mode.md`, and `docs/guard/guard-check.md`. `guardAttach` in `@botsrated/x402-preflight` is a customer-policy pass/fail on amount, payTo, network, and `resource.url` host. It does not change `failOpen` (still defaults true) and does not change the SDK `$1` spend cap. `POST /v1/guard/check` and the `guard_check` MCP tool stay dark unless `FEATURE_GUARD_CHECK` is the exact string `true`. The stub is read-only, bearer-scoped, and does not write D1. Policy signatures refuse `botsrated-prod-1` and `botsrated-prober-1`. The stub holds no private key.
- Courthouse: `spec/courthouse/` is a static folder (`index.html`, `verify-booth.mjs`, and a byte copy of `verify-core.mjs`) that checks one pasted receipt link or JSON in the browser. Status is `signature valid`, `signature invalid`, `key unknown`, or `redacted copy` for a withheld copy. A link is fetched only as `https://botsrated.com/receipt/<20 hex>` plus allowlisted `host`, `mcp`, `day`, and `s`. No share store. The Attach Guard link stays off unless the page URL has `?soft=1`. No package version bump.
- Docs: Agent-builds-agent Guard attach recipe in `llms-install.md` (section “When scaffolding x402 pay (coding agents)”), with the same words in `.cursor/rules/botsrated-guard-attach.mdc` and `docs/agent-skills/botsrated-guard-attach/SKILL.md`. OpenAI Agents, LangGraph, and Llama Stack stay `pip install` of the PyPI 0.1.1 packages. LangChain, LlamaIndex, and Microsoft Agent Framework stay PyPI 0.1.4. `@botsrated/ai-sdk` stays npm 0.1.3 (registry README may still say publishing soon). Google ADK and CrewAI (`google-adk-botsrated`, `crewai-botsrated`, PyPI 0.1.0) stay out of that primary list because their PyPI long_descriptions still say the packages are not on PyPI. No package version bump.
- Docs-truth 0.1.1: `botsrated-openai-agents`, `langgraph-botsrated`, and `llama-stack-botsrated` bump 0.1.0 → 0.1.1 so a republish refreshes the PyPI long_description. Install lines lead with `pip install <package>` and `attach_payment_guard`. Depends on `botsrated>=0.3.1,<0.4`. No guard behavior change. Google ADK, CrewAI, and pydantic-ai stay off PyPI. Publish is separate.
- Payment guard (`botsrated` and `@botsrated/x402-preflight`): hosted preflight and `POST /v1/policy/check` keep a 3 s default and clamp `timeout` / `timeoutMs` to 10 s. HTTP 503, HTTP 429, and a transport timeout read `Retry-After` (else 5 s, at most 60 s) and open an in-process circuit so later hosted lookups in that process skip until the wait ends. Those cases stay `botsrated_unreachable` / `remote_policy_unavailable` on the fail-open path. They are not a pass. The lookup still sends only the host name and does not fetch the seller. No package version bump; publish is separate.
- Docs: public install lines for `botsrated-openai-agents` name PyPI 0.1.0 (`pip install botsrated-openai-agents`, `attach_payment_guard`). Depends on `botsrated>=0.3.1,<0.4`. No package version bump in that pass. Google ADK, CrewAI, and pydantic-ai stay off PyPI.
- Docs: public plans copy lists alerts-free at $0 (1 seller, daily digest) and Pro at the standing prices ($19 / month by card, or alerts-50 at $29 / 30 days USDC, up to 50 sellers or tools on the same slots). Paid BotPulse is retired; the free feed stays. No package version bump.
- `langchain-botsrated` and `botsrated-openai-agents`: omit `token` and `attach_payment_guard` reads `BOTSRATED_TOKEN` (explicit `token` wins; empty means unset), matching the other wedges. All Python wedges pin `botsrated>=0.3.1,<0.4`. Not in `langchain-botsrated` 0.1.4 on PyPI. (#36)
- Maintenance: `@botsrated/x402-preflight` dev dependencies `@x402/core`, `@x402/evm`, `@x402/fetch` 2.28.0 -> 2.29.0, which moves them to zod 4.6.6+ and clears GHSA-mrhx-c7xc-m3w5 (high, zod < 4.6.6) from the dev tree. Test-only; the published package has no runtime dependencies. `npm audit` 0. No package version bump.
- Receipt check: `spec/verify.mjs` keeps an object `payment` (signed on `mcp_probe`) and still drops string `payment` hints. `spec/receipt-page.mjs` is the browser page for that same check (`signature valid` / `signature invalid` / `key unknown`). The pasted CLI URL is single-quoted and built only from a 20-hex id plus allowlisted `host`, `mcp`, `day`, and `s`. `verify.mjs` needs `verify-core.mjs` and `verify-node.mjs` beside it. The page is not on the live host until Pages returns it. `GET /v1/verify` is not mounted; `verifyResultJson` is the same result for a later free route. No package version bump.
- Docs: public install and status lines for `@botsrated/ai-sdk` name npm 0.1.3 (0.1.4 is not published). `langchain-botsrated` 0.1.4 copy names the published dependency `botsrated>=0.3.0,<0.4`.
- This release is README and version strings only (no guard behavior change): `botsrated` 0.3.1, `@botsrated/x402-preflight` 0.3.1, `@botsrated/ai-sdk` 0.1.3, `langchain-botsrated` 0.1.4, `llama-index-tools-botsrated` 0.1.4, `agent-framework-botsrated` 0.1.4. Each package Status line names that version. Pins stay `botsrated>=0.3.0,<0.4` and `@botsrated/x402-preflight` `^0.3.0`. Unpublished wedges stay not published.
- Docs: install lines for `langchain-botsrated`, `llama-index-tools-botsrated`, and `agent-framework-botsrated` name PyPI 0.1.3, which includes `attach_payment_guard`. No package version bump.
- Docs: registry install lines, shared `BOTSRATED_TOKEN` / `fail_mode` copy, and MAF no-preset `pay_to_invalid="block"` parity. No package version bump. Lockfiles were already on `@botsrated/x402-preflight` 0.3.0.
- `pydantic-ai-botsrated` (`integrations/pydantic-ai`, not published): `attach_payment_guard(x402_client, preset=..., fail_mode=..., token=...)` registers `PaymentGuard` on the caller's x402 client. Pairs with Pydantic AI; it is not an agent or graph runtime. Omit `preset` for advice only; `carefulBuyer` and `strict` block an unobserved payTo only when selected. `fail_mode` is `"open"` or `"closed"` (omit for fail-open). On a remote `decision: null`, HTTP 503, or transport failure, closed blocks and open reports info; a missing decision is not a pass. A remote block stops the payment. A remote pass does not clear a local block. `token` / `BOTSRATED_TOKEN` is passed as `remote_policy={"token", "fail_mode"}` (botsrated>=0.3.0,<0.4 has `parse_remote_policy`); a bare token string is never passed. `botsrated_payment_hooks(guard, paid_tools={...})` returns a Pydantic AI `Hooks` capability (`pydantic-ai-slim` 2.x extra) that registers `before_tool_execute(tools=[...])` for named paid tools only. On a block it raises `ToolFailed` (or `SkipToolExecution` when `ToolFailed` is absent) and does not run the tool. It does not raise `ModelRetry`. Checked against the public types in pydantic-ai-slim 2.63.0. `botsrated_preflight` is free and does not attach a guard. The guard calls free preflight at https://botsrated.com. It does not sign payments or hold funds.
- `@botsrated/mastra` (`integrations/mastra`, not published): `attachPaymentGuard(x402Client, { preset?, failMode?, token? })` (alias `attach_payment_guard`) registers `createPaymentGuard` on the caller's x402 client. Pairs with Mastra. It is not an agent, workflow, or tool runtime. Omit `preset` for advice only; `carefulBuyer` and `strict` block an unobserved payTo only when selected. `failMode` is `"open"` or `"closed"` (omit for fail-open). On a remote `decision: null`, HTTP 503, or transport failure, closed blocks and open reports info; a missing decision is not a pass. A remote block stops the payment. A remote pass does not clear a local block. `token` / `BOTSRATED_TOKEN` is passed as `remotePolicy: { token, failMode }` (`@botsrated/x402-preflight` `^0.3.0` exports `normalizeRemotePolicy`); a bare token string is never passed. `botsratedBeforeToolCall(guard, { paidTools, next? })` returns Mastra `ToolHooks` for named paid tools. On a block it returns `{ proceed: false, output: { blocked: true, reason } }` and the tool does not run. An unreadable payment context blocks. `botsratedPreflight` is free and does not attach a guard. The guard calls free preflight at https://botsrated.com. It does not sign payments or hold funds.
- `@botsrated/ai-sdk` (`integrations/vercel-ai-sdk`; 0.1.3 published on npm 2026-10-28): `attachPaymentGuard(x402Client, { preset?, failMode?, token? })` (alias `attach_payment_guard`) registers `createPaymentGuard` on the caller's x402 client. Pairs with the Vercel AI SDK. It is not a generation runtime. Omit `preset` for advice only; `carefulBuyer` and `strict` block an unobserved payTo only when selected. `failMode` is `"open"` or `"closed"` (omit for fail-open). On a remote `decision: null`, HTTP 503, or transport failure, closed blocks and open reports info; a missing decision is not a pass. A remote block stops the payment. A remote pass does not clear a local block. `token` / `BOTSRATED_TOKEN` is passed as `remotePolicy: { token, failMode }` (`@botsrated/x402-preflight` `^0.3.0` exports `normalizeRemotePolicy`); a bare token string is never passed. A tool-level `needsApproval` helper is deferred: pinned AI SDK 7 deprecates it (a boolean asks the user; it does not deny). `botsratedPreflight`, `botsratedCheck`, and `botsratedTools` stay optional and do not attach a guard. The free preflight tool still reports `decision.action` `block` for an unobserved payTo (`payToMismatch: "block"`), because x402-preflight 0.2 defaults that rule to warn. No custody and no payment signing.
- `agent-framework-botsrated` (`integrations/microsoft-agent-framework`; 0.1.3 published on PyPI 2026-10-28): `attach_payment_guard(x402_client, preset=..., fail_mode=..., token=...)` registers `PaymentGuard` on the caller's x402 client. Pairs with Microsoft Agent Framework; it is not an agent or workflow runtime. Omit `preset` for advice only; `carefulBuyer` and `strict` block an unobserved payTo only when selected. `fail_mode` is `"open"` or `"closed"` (omit for fail-open). On a remote `decision: null`, HTTP 503, or transport failure, closed blocks and open reports info; a missing decision is not a pass. A remote block stops the payment. A remote pass does not clear a local block. `token` / `BOTSRATED_TOKEN` is passed as `remote_policy={"token", "fail_mode"}` (botsrated>=0.3.0,<0.4 has `parse_remote_policy`); a bare token string is never passed. `BotsRatedPaymentMiddleware` accepts that same guard, or `preset` / `fail_mode` / `token`, and checks only named payment tools. On a block it raises `BotsRatedPaymentBlocked` when `on_block="raise"`, otherwise it returns the blocked result and does not run the tool. With no guard and no preset, fail_mode, or token, the middleware keeps its existing free-preflight guard and still blocks an unobserved payTo. Setting `fail_mode` or `token` without a `preset` keeps that payTo block and blocks an invalid payTo (`pay_to_invalid="block"`); it does not switch the default to advice-only, and `fail_mode` still defaults to open. `botsrated_check_payment_tool` is free and does not attach a guard. The guard calls free preflight at https://botsrated.com. It does not sign payments or hold funds.
- `llama-stack-botsrated` (`integrations/llama-stack`, not published): `attach_payment_guard(x402_client, preset=..., fail_mode=..., token=...)` registers `PaymentGuard` on the caller's x402 client. Pairs with Llama Stack as a payment-client wrap. Llama Stack stays the runtime, the distribution, and the inference server. A secondary before-tool hook is deferred: Llama Stack public docs have no stable user-facing before-tool API, and this package does not invent one. Omit `preset` for advice only; `carefulBuyer` and `strict` block an unobserved payTo only when selected. `fail_mode` is `"open"` or `"closed"` (omit for fail-open). On a remote `decision: null`, HTTP 503, or transport failure, closed blocks and open reports info; a missing decision is not a pass. A remote block stops the payment. A remote pass does not clear a local block. `token` / `BOTSRATED_TOKEN` is passed as `remote_policy={"token", "fail_mode"}` (botsrated>=0.3.0,<0.4 has `parse_remote_policy`); a bare token string is never passed. `botsrated_preflight` is free, calls https://botsrated.com only, and does not attach a guard. No custody and no payment signing.
- `crewai-botsrated` (`integrations/crewai`, not published): `attach_payment_guard(x402_client, preset=..., fail_mode=..., token=...)` registers `PaymentGuard` on the caller's x402 client. Pairs with CrewAI; it is not a crew runtime. Omit `preset` for advice only; `carefulBuyer` and `strict` block an unobserved payTo only when selected. `fail_mode` is `"open"` or `"closed"` (omit for fail-open). On a remote `decision: null`, HTTP 503, or transport failure, closed blocks and open reports info; a missing decision is not a pass. `token` / `BOTSRATED_TOKEN` is passed as `remote_policy={"token", "fail_mode"}` (botsrated>=0.3.0,<0.4 has `parse_remote_policy`); a bare token string is never passed. `register_botsrated_pre_tool_hook(guard, paid_tools={...})` registers CrewAI `PRE_TOOL_CALL` (`@on(InterceptionPoint.PRE_TOOL_CALL)`; legacy `@before_tool_call` when that API is absent) for named paid tools only. On a block it raises `HookAborted(reason=..., source="botsrated")` (legacy returns `False`) and does not run the tool. `botsrated_preflight` is free and does not attach a guard. The guard calls free preflight at https://botsrated.com. It does not sign payments or hold funds.
- `google-adk-botsrated` (`integrations/google-adk`, not published): `attach_payment_guard(x402_client, preset=..., fail_mode=..., token=...)` registers `PaymentGuard` on the caller's x402 client. Pairs with Google ADK; it is not an agent runtime. Omit `preset` for advice only; `carefulBuyer` and `strict` block an unobserved payTo only when selected. `fail_mode` is `"open"` or `"closed"` (omit for fail-open). On a remote `decision: null`, HTTP 503, or transport failure, closed blocks and open reports info; a missing decision is not a pass. `token` / `BOTSRATED_TOKEN` is passed as `remote_policy={"token", "fail_mode"}` (botsrated>=0.3.0,<0.4 has `parse_remote_policy`); a bare token string is never passed. `botsrated_before_tool_callback` is an ADK `before_tool_callback` for named opaque paid tools and, on a block, returns only `botsrated_payment_reason` so the tool does not run. `botsrated_preflight` is free and does not attach a guard. The guard calls free preflight at https://botsrated.com. It does not sign payments or hold funds.
- `langgraph-botsrated` (`integrations/langgraph`, not published): `attach_payment_guard(x402_client, preset=..., fail_mode=..., token=...)` registers `PaymentGuard` on the caller's x402 client. Pairs with LangGraph; it is not a graph runtime. Omit `preset` for advice only; `carefulBuyer` and `strict` block an unobserved payTo only when selected. `fail_mode` is `"open"` or `"closed"` (omit for fail-open). On a remote `decision: null`, HTTP 503, or transport failure, closed blocks and open reports info; a missing decision is not a pass. `token` / `BOTSRATED_TOKEN` is passed as `remote_policy={"token", "fail_mode"}` (botsrated>=0.3.0,<0.4 has `parse_remote_policy`); a bare token string is never passed. `botsrated_payment_middleware` runs that same guard before an opaque pay node and, on a block, returns only `botsrated_payment_reason`. `botsrated_preflight` is free and does not attach a guard. The guard calls free preflight at https://botsrated.com. It does not sign payments or hold funds.
- `botsrated-openai-agents` (`integrations/openai-agents`, not published): `attach_payment_guard(x402_client, preset=..., fail_mode=..., token=...)` registers `PaymentGuard` on the caller's x402 client. Pairs with the OpenAI Agents SDK; it does not replace `Agent` or `Runner`. Omit `preset` for advice only; `carefulBuyer` and `strict` block an unobserved payTo only when selected. `fail_mode` is `"open"` or `"closed"` (omit for fail-open). `token` / `BOTSRATED_TOKEN` is passed as `remote_policy` / `remotePolicy` (botsrated>=0.3.0,<0.4 has `parse_remote_policy`); `botsrated_preflight_tools()` returns free preflight tools and does not attach a guard. The guard calls free preflight at https://botsrated.com. It does not sign payments or hold funds.
- `langchain-botsrated` and `llama-index-tools-botsrated` (0.1.3 published on PyPI 2026-10-28), and `botsrated-openai-agents` (not published): with `remote_policy` in `PaymentGuard`, `attach_payment_guard(token=...)` passes `{"token": token, "fail_mode": fail_mode or "open"}`, not the bare token.
- `llama-index-tools-botsrated` (0.1.3 published on PyPI 2026-10-28): `attach_payment_guard(x402_client, preset=..., token=..., fail_mode=...)` registers `PaymentGuard` on an x402 client. `BotsRatedToolSpec()` stays free preflight only and does not attach a guard. Omit `preset` for advice only; `fail_mode` is `"open"` or `"closed"` and is omitted by default (fail-open). `token` is passed as `remote_policy` / `remotePolicy` only when `parse_remote_policy` is present; a configured token on an install without it raises and is not dropped.
- `langchain-botsrated` (0.1.3 published on PyPI 2026-10-28): `attach_payment_guard(x402_client, preset=..., token=..., fail_mode=...)` registers `PaymentGuard` on an x402 client. `botsrated_tools()` stays free preflight only and does not attach a guard. Omit `preset` for advice only; `fail_mode` is `"open"` or `"closed"` and is omitted by default (fail-open). `token` is passed as `remote_policy` / `remotePolicy` only when `parse_remote_policy` is present; a configured token on an install without it raises and is not dropped.
- Published on the registries: `@botsrated/ai-sdk` 0.1.3, `langchain-botsrated` 0.1.3, `llama-index-tools-botsrated` 0.1.3, and `agent-framework-botsrated` 0.1.3. `attach_payment_guard` is in those 0.1.3 releases. Other wedges stay off the registries. Dependency range is `botsrated>=0.3.0,<0.4` and `@botsrated/x402-preflight` `^0.3.0`.
- A configured `token` / `BOTSRATED_TOKEN` on an install with no `parse_remote_policy` (Python) or `normalizeRemotePolicy` (TypeScript) raises. The token is not dropped.
- Public copy: preflight is described as free, no key, rate limits (it stays free), including client tool text. Free daily quota wording is 25 checks and 3 reports per client IP per UTC day. BotPulse is named as a separate digest and alerts product. No package version bump.
- Payment guard 0.2.1 is on npm (`@botsrated/x402-preflight`, 2026-10-27) and PyPI (`botsrated`, 2026-10-27). Named presets are under 0.2.1 below. `0.2.0` is also on both registries (2026-10-25).
- Public docs and `FREE_DAILY_QUOTA`: 25 checks and 3 reports per client IP per UTC day. Prices unchanged ($0.001 check, $0.002 report, $0.01 best). Preflight stays free, no key, rate limits. The payment guard still asks unpaid first and does not enforce the quota itself. No package version bump.

- Dev tooling (no package release): vitest 3.2 -> 4.1.12 in `integrations/x402-client` and `integrations/vercel-ai-sdk`
  (GHSA-5gmw-xhrv-c9v3 tinypool, GHSA-82fw-gwwq-j7x9 / GHSA-qxg6-89mg-rqv8 vitest; test-only, not in the published
  packages); viem dev dependency 2.57.11.
- Release drafts, after Security's review of PR #4 (F-1, F-2, F-4):
  - The approval summary's "changes since the last release" now starts at the commit of the last version actually
    published on the registry (npm `gitHead`, or its provenance commit; for PyPI the tag of PyPI's latest version),
    not the newest `<package>-v*` tag, which anyone with Write could plant. Tags whose version isn't on the
    registry, or that don't point at the registry's commit, are shown as a WARNING; if the base can't be
    determined, the summary says so loudly and starts at the first commit. New self-test
    `integrations/release-tools/test-release-summary.sh` (fake npm and PyPI, no network).
  - Commit subjects, authors and file names in the summary are HTML-escaped inside `<pre>` blocks, so they can't
    render Markdown or break out of the block with ``` or `</pre>`.
  - `docs/drafts/README.md` describes the separate `botsrated-bot` account and the main ruleset now in place.
- Release drafts, after Security's review of the phone gate:
  - Before approval, the run's Summary shows "What you are approving": who started it, the commit, a compare link
    and commit list since the last `<package>-v*` tag (or the first commit), and the sha256 of every file to be
    published. The publish job re-checks those checksums (new `integrations/release-tools/release-summary.sh`).
  - npm dry runs no longer use the `npm-publish` environment (no approval, no id-token, no `--provenance`).
  - `docs/drafts/README.md` no longer overstates 2FA: it's checked at sign-in, and an API approval with a token
    needs none. The setup is described for both a shared and a separate bot account, with admin bypass and the
    "Allow GitHub Actions to create and approve pull requests" setting.
- Release drafts: the release gate no longer needs signed tags. A run is a manual `workflow_dispatch` from main
  whose `version` input must match the package manifest. Everything is built from the run's exact commit, and
  publishing waits for the required reviewer's approval in the `npm-publish` / `pypi-publish` environment. After a successful
  publish, CI creates the `<package>-v<version>` tag itself. `verify-tag.sh` stays as an optional check. See
  `docs/drafts/README.md`.
- Release drafts (no package release; `docs/drafts/`, not installed): tag signatures are verified only against
  pinned keys (fresh GNUPGHOME, fingerprint allowlist `integrations/release-tools/signers.txt`, self-test
  `test-verify-tag.sh`); the published npm tarball is built with `npm ci --ignore-scripts` and must match the tested
  build byte for byte; the npm CLI is installed only from a checksum-verified tarball.
- Repo: SECURITY.md, CONTRIBUTING.md, issue and pull request
  templates, this changelog.

## 0.3.2 (both packages) - 2026-11-10

`botsrated` 0.3.2 on PyPI and `@botsrated/x402-preflight` 0.3.2 on npm.

- Guard clients 0.3.2: `@botsrated/x402-preflight` and `botsrated` add four checks that the live Guard page already describes. `repeat_payment` is a local 60-second warning when the same payment identifier, or the same host, route, amount and nonce, repeats. A third identical payment stays a warning. `replay_tested` stays false; the check does not resend a settled payment. `delivery_check` warns after a wrapped payment unless the body is non-empty, the content type is one the check accepts, and a JSON schema the seller declared matches. A 2xx alone is not a delivery. This check does not block. `payto_base58_format` warns when a Solana payTo is not a base58 32-byte public key. A Base payTo is not judged. The Base USDC rule is unchanged. `quote_above_listing` warns when the quote is above the listed amount, including when a policy-check body names that reason instead of collapsing it into `remote_policy`. All four warn by default. `policies.strict` / `strictGuardPolicy` do not block them.
- Guard clients 0.3.2 follow-up: an invalid Solana payTo is `payto_base58_format` only, not also `payto_invalid` with the 20-byte hex sentence. A valid Solana payTo gets neither. A Base payTo is still not judged by `payto_base58_format`. `createPrePaymentGuard` / `PrePaymentGuard` sets the delivery note only when the decision allows the payment, so a blocked hook does not warn `delivery_check` on the unpaid response. The delivery note reads at most 1 MB in the background, stops after 5 seconds, and does not hold `wrapFetch` or the caller's `cancel()`. A seller JSON schema stops after a work budget, including each property, required key, enum value, and comparison. Each comparison also spends budget for the response value's size, and object or array literals are compared by structure and stop at the first mismatch, so a nested body is not serialized. A response object's keys are counted once and that count is charged. A remote policy block on `quote_above_listing` stays a block. The Python delivery check does not read a streamed response. The check warns. A non-hex payTo on a network that is not Solana, including an unknown or missing network, stays `payto_invalid` and still blocks under `strictGuardPolicy`. A valid Solana payTo is compared with the recorded base58 payTos, including when the observed network is missing. `base` and `eip155:8453`, and `solana` and `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`, compare as the same network. The strings on a quote are not rewritten.

## 0.3.1 (both packages)

`botsrated` 0.3.1 on PyPI and `@botsrated/x402-preflight` 0.3.1 on npm. README Status and install lines name 0.3.1. User-Agent version strings match the package version. No guard behavior change.

## 0.3.0 (both packages) - 2026-10-28

Published 2026-10-28: `botsrated` 0.3.0 on PyPI, `@botsrated/x402-preflight` 0.3.0 on npm.

- Payment guard (Python `botsrated` and `@botsrated/x402-preflight`): optional `remote_policy` / `remotePolicy` calls `POST /v1/policy/check` with the seller host and quote before paying, and merges that answer with local rules (a remote block stops the payment). On HTTP 503, 404, or `decision: null`, the customer `fail_mode` / `failMode` applies (`open` records an info reason; `closed` stops the payment). A missing decision is not turned into a pass. `decided_by` and `not_a_botsrated_rating` are kept when the server sends them. The last `policy_version` is remembered. The policy decision is not signed. Unset, local presets are unchanged. Same option on `PrePaymentGuard` / `createPrePaymentGuard`.
- Framework attaches that check for `remote_policy` / `remotePolicy` now send `BOTSRATED_TOKEN`.

## 0.2.1 (both packages; published)

`@botsrated/x402-preflight` 0.2.1 and `botsrated` 0.2.1 add named payment-guard presets on top of the 0.2.0
guard. Published on npm and PyPI on 2026-10-27.

Added (both):
- `policies.carefulBuyer` / `POLICIES["carefulBuyer"]`: alias of `strict`. Stops a payment when the payTo wasn't
  observed, is invalid, the 402 names another host, or the URL being paid is unknown. A price above the last observed
  amount still warns. An uncovered or stale host stays informational.
- `presets["dry-run-only"]` / `PRESETS["dry-run-only"]` and `dryRunOnly()` / `dry_run_only()`: dry-run advice. Logs
  `wouldBlock` / `would_block` and never stops a payment. `preset: "dry-run-only"` / `preset="dry-run-only"` forces
  dry-run. No new rule axis.
- Docs: pick a named preset, optionally dry-run. Decisions and `preflight` return facts and receipt links. No score
  and no grade. The zero-config default stays `policies.warn` / `POLICIES["warn"]`.

## 0.2.0 (both packages; published)

`@botsrated/x402-preflight` 0.2.0 and `botsrated` 0.2.0 add the **payment guard** and change existing decision
logic. Published on npm and PyPI on 2026-10-25. Read the items marked **Decision logic** before upgrading.

Why: agents that resend a payment after an ambiguous error can pay twice (AgentKit
[#1547](https://github.com/coinbase/agentkit/issues/1547) measured it; [#1483](https://github.com/coinbase/agentkit/issues/1483)
describes a possible case from a code read; LangChain [#40688](https://github.com/langchain-ai/langchain/issues/40688)
shows a tool retried three times). The guard lowers that risk; it can't rule it out.

Added (both):
- Payment guard (`createPaymentGuard` / `PaymentGuard`), advice-only by default (`policies.warn` /
  `POLICIES["warn"]`); payments are stopped only by a policy you choose (`policies.strict`). `dryRun` / `dry_run` is
  the recommended first setting. `hosted: false` / `hosted=False` sends nothing to botsrated.com.
- `payment-identifier` retry key (`pay_` + 128 random bits), added through x402's extension mechanism only when the
  seller's 402 advertises the extension (about 2.2%: 81 of 3,739 seller hosts in our probe database, Oct 24, 2026;
  6 required it). Never reused across sellers, payTo addresses or routes.
- Read-only on-chain payment state with three answers: `settled` (two RPCs on different hosts, `safe` tag, chain id
  8453, pinned USDC, exact receipt), `unknown` (`payment_state_unknown`, never retried) and `expired_unsettled`
  (only when the block read on both RPCs, `safe` by default, has a timestamp at or after `validBefore` + margin;
  otherwise `unknown` with reason `chain_not_past_expiry`). Settings: `marginSeconds` / `margin_seconds` (default
  60, minimum 30), `expiryTag` / `expiry_tag` (`"safe"` or `"finalized"`). The state is read at the exact block
  number whose timestamp was checked. Default RPCs: `https://mainnet.base.org`, `https://base-rpc.publicnode.com`
  (configurable; both must agree). Optional third RPC of your own (`extraRpc` / `extra_rpc`, or three `rpcs`):
  2 of 3 must answer and agree, and any RPC reporting the authorization used rules out `expired_unsettled`.
- Payment guard rule `paidUrlUnknown` / `paid_url_unknown` (reason `paid_url_unknown`): warn by default, **block** in
  `policies.strict` / `POLICIES["strict"]`, when the URL being paid is unknown (no `wrapFetch` / `guard.request`).
  The "payment to BotsRated" note applies only when the real request host is botsrated.com, never because of the
  402's own `resource.url`.
- CI tests that the guard can't sign, send or resend a payment (`test/c1-no-repay.test.ts`,
  `tests/test_c1_no_repay.py`), never sends a path or query, and never uses judgment words in its messages. The source scan also forbids dynamic module loaders
  (`createRequire`, `require(`, `getBuiltinModule` other than the one `node:async_hooks` call).
- Every decision has a `disputeUrl` / `dispute_url` (https://botsrated.com/disputes); messages state facts only.
- `User-Agent: botsrated-x402-preflight/<version>` / `botsrated-python/<version>`.
- READMEs: hosted lookups stay on by default and send only the seller's host name (`hosted: false` / `hosted=False`
  turns them off); a privacy note on on-chain checks (the RPC operators, Coinbase for `mainnet.base.org` and Allnodes
  for `base-rpc.publicnode.com`, see the payer address, nonce and IP; bring your own RPCs); a warning that another
  hook returning `recovered` (yours or another library's) makes x402 pay again.

Changed:
- **Decision logic:** the legacy `strictGuardPolicy` / `STRICT_GUARD_POLICY` now also sets `requireRequestUrl` /
  `require_request_url`, so it stops a payment whose real request URL is unknown (`no_request_url`). Use
  `guard.wrapFetch` / `guard.forRequest(url)` (TS) or `wrap_get` / `x402_hook_for(url)` (Python) with it.
- On-chain checks: more than 3 RPCs (`rpcs` plus `extraRpc` / `extra_rpc`) is now a configuration error
  (`RangeError` / `ValueError`) when the guard is created or `checkPaymentState` / `check_payment_state` runs, instead
  of the extra RPCs being dropped silently.
- On-chain checks: `marginSeconds` / `margin_seconds` is clamped to 30 s .. 1 day; infinity no longer raises in
  Python (`OverflowError`) or falls back to 60 in TS; NaN or a non-number uses 60. A Python string margin such as
  `"90"` now uses 60, as in TS.
- Docs: custom policies leave `paidUrlUnknown` / `paid_url_unknown` at warn unless set.
- Payment guard: the default hosted lookup timeout is 3 s (`timeoutMs: 3000` / `timeout=3.0`); it was 1.5 s in
  the 0.2.0 drafts. A slow or unreachable BotsRated still fails open.
- **Decision logic:** the pre-payment guard's default for a payTo BotsRated's probes did not record is now **warn**
  (was block). Use `strictGuardPolicy` / `STRICT_GUARD_POLICY` (or `payToMismatch: "block"`) to keep the old
  behavior.
- **Decision logic:** reason codes renamed to fact-only names: `payto_not_observed`, `payto_invalid`,
  `network_not_observed`, `data_stale`, `botsrated_unreachable`, `hook_error`, `invalid_resource_url`.
- **Decision logic:** a malformed `resource.url` or an internal error no longer throws; it follows `failOpen` /
  `fail_open` (`invalid_resource_url`, `hook_error`).
- **Decision logic:** BotsRated's own paid quotes without `maxTimeoutSeconds` are now refused (`terms_rejected`); the
  `payment-identifier` extension on them is tolerated (never signed).
- Preflight requests send only the host name (`?url=<host>`), never the path or query.
- Seller-supplied text in errors and decisions is stripped of control characters and capped; payment headers are
  capped at 16 KB.
- `@botsrated/x402-preflight`: zero runtime dependencies, requires Node 20+, new subpath exports
  `./payment-guard` and `./onchain`; `dist/` is built on `npm test` and `npm pack`.
- `botsrated`: dependency ranges have upper bounds (`httpx>=0.27,<1`, `x402[httpx,evm]>=2.25,<3`).
- `botsrated`: `import botsrated` and `from botsrated import PaymentGuard` no longer load `botsrated.client` (the
  signing client); `BotsRatedClient` and the legacy guard load on first use. Public names are unchanged.
- `@botsrated/x402-preflight`: `_resetChainCache` (a test helper) is no longer exported from `./onchain` or the
  package root.
- `best()` without paid lookups no longer mentions a free daily quota (`/v1/best` has none); the Python message names
  `x402_client`.
- When no BotsRated lookup happened, the decision message says no seller facts were checked.
- `@botsrated/x402-preflight`: `mcpPaymentApprover` throws `invalid_host` when an `allowResourceHosts` entry contains
  `*` (wildcards were never supported; such an entry used to be compared as a literal host and never matched).
- `botsrated` (Python): `host_of` reads backslashes as forward slashes before parsing, as WHATWG URL parsers do, so it
  returns the same host as the TypeScript `hostOf` for inputs such as `https://evil.example\@good.example`.

## botsrated (PyPI)

### 0.1.6
- Host checks normalize IDNA (punycode), case and trailing dots.
- The request-URL check tolerates an apex <-> www redirect (`example.com` vs `www.example.com`); any other host is
  still blocked.

### 0.1.5
- The pre-payment guard can take the URL actually being requested and paid (`guard.wrap_get`, `paying_request`,
  `x402_hook_for`, or `decide(..., request_url=...)`). It looks up that host and blocks with `resource_url_mismatch`
  (even when failing open) if the seller's 402 `resource.url` names another host.
  `GuardPolicy(require_request_url=True)` blocks hook payments with no known request URL.
- Payment amounts must be ASCII digits (`[0-9]+`).
- Ships `py.typed`. Fixed a mypy error in the paid call.

### 0.1.4
- Paid BotsRated lookups sign only a quote rebuilt from allowlisted fields (one EIP-3009 USDC payment on Base to
  BotsRated's payTo at the published price).

### 0.1.3
- Paid BotsRated calls refuse Permit2 / approval quotes and payment extensions.

### 0.1.2
- A paid attempt never refunds the budget, even when the answer came from the free quota.

### 0.1.1
- Fail closed on paid-route quotes; failed paid calls stay counted against the budget; a listing's payTo never
  counts as confirmation.

### 0.1.0
- First release: free preflight, paid check / report / best through any x402 client, pre-payment guard.

## langchain-botsrated (PyPI)

### 0.1.5
- README Status names 0.1.5 and `pip install langchain-botsrated` with `attach_payment_guard`. Requires `botsrated>=0.3.1,<0.4`. Omit `token` and `attach_payment_guard` reads `BOTSRATED_TOKEN` (explicit `token` wins). That env read was already on main and was not in PyPI 0.1.4. No other guard behavior change from 0.1.4.

### 0.1.4
- README Status names 0.1.4 and includes `attach_payment_guard`. Requires `botsrated>=0.3.0,<0.4`. No guard behavior change from 0.1.3.

### 0.1.3
- Published on PyPI on 2026-10-28. Requires `botsrated>=0.3.0,<0.4`. The earlier draft pin `botsrated>=0.1.6,<0.3` is not this release's pin.
- Keeps blocking a payTo BotsRated's probes never recorded, with any supported botsrated version: the package now
  passes `GuardPolicy(pay_to_mismatch="block")` explicitly, because botsrated 0.2 made that advice-only by default.
  The reason code is `payto_not_observed` with botsrated 0.2 (`payto_mismatch` with 0.1.x).

### 0.1.2
- Depends on `botsrated>=0.1.5,<0.2`. Docstrings point to `x402_client=`.

### 0.1.1
- Depends on `botsrated>=0.1.4` (paid lookups sign only a rebuilt quote).

### 0.1.0
- First release: preflight and check tools.

## llama-index-tools-botsrated (PyPI)

### 0.1.5
- README Status names 0.1.5 and `pip install llama-index-tools-botsrated` with `attach_payment_guard`. Requires `botsrated>=0.3.1,<0.4` (0.1.4 required `>=0.3.0`). This package does not read `BOTSRATED_TOKEN`; pass `token=`. No other guard behavior change from 0.1.4.

### 0.1.4
- README Status names 0.1.4 and includes `attach_payment_guard`. Requires `botsrated>=0.3.0,<0.4`. No guard behavior change from 0.1.3.

### 0.1.3
- Published on PyPI on 2026-10-28. Requires `botsrated>=0.3.0,<0.4`. The earlier draft pin `botsrated>=0.1.6,<0.3` is not this release's pin.
- Keeps blocking a payTo BotsRated's probes never recorded, with any supported botsrated version: the package now
  passes `GuardPolicy(pay_to_mismatch="block")` explicitly, because botsrated 0.2 made that advice-only by default.
  The reason code is `payto_not_observed` with botsrated 0.2 (`payto_mismatch` with 0.1.x).
- `attach_payment_guard(x402_client, preset=..., token=..., fail_mode=...)` registers `PaymentGuard` on the
  caller's x402 client. `BotsRatedToolSpec()` does not attach a guard.

### 0.1.2
- Depends on `botsrated>=0.1.5,<0.2`. Docstrings point to `x402_client=`.

### 0.1.1
- Depends on `botsrated>=0.1.4` (paid lookups sign only a rebuilt quote).

### 0.1.0
- First release: `BotsRatedToolSpec`.

## agent-framework-botsrated (PyPI)

### 0.1.5
- README Status names 0.1.5 and includes the middleware, the check tool, and `attach_payment_guard`. Requires `botsrated>=0.3.1,<0.4` (0.1.4 required `>=0.3.0`). Omit `token` and `attach_payment_guard` reads `BOTSRATED_TOKEN`. No other guard behavior change from 0.1.4.

### 0.1.4
- README Status names 0.1.4 and includes the middleware, the check tool, and `attach_payment_guard`. Requires `botsrated>=0.3.0,<0.4`. No guard behavior change from 0.1.3.

### 0.1.3
- Published on PyPI on 2026-10-28. Requires `botsrated>=0.3.0,<0.4`. The earlier draft pin `botsrated>=0.1.6,<0.3` is not this release's pin.
- Keeps blocking a payTo BotsRated's probes never recorded, with any supported botsrated version: the package now
  passes `GuardPolicy(pay_to_mismatch="block")` explicitly, because botsrated 0.2 made that advice-only by default.
  The reason code is `payto_not_observed` with botsrated 0.2 (`payto_mismatch` with 0.1.x).

### 0.1.2
- `__version__` comes from the installed package metadata.

### 0.1.1
- Depends on `botsrated>=0.1.5,<0.2`. The middleware's amount check accepts ASCII digits only.

### 0.1.0
- First release: `BotsRatedPaymentMiddleware` (a `FunctionMiddleware` pre-payment check), a check tool and the
  hosted MCP server helper.

## botsrated-openai-agents (PyPI)

### 0.1.1
- README long_description refresh. Status names 0.1.1 and `pip install botsrated-openai-agents` with `attach_payment_guard`. Depends on `botsrated>=0.3.1,<0.4`. No guard behavior change from 0.1.0. PyPI 0.1.0 still carried the pre-publish "not on PyPI" description.

### 0.1.0
- First published release. `attach_payment_guard` on the caller's x402 client. Pairs with the OpenAI Agents SDK; does not replace `Agent` or `Runner`.

## langgraph-botsrated (PyPI)

### 0.1.1
- README long_description refresh. Status names 0.1.1 and `pip install langgraph-botsrated` with `attach_payment_guard`. Depends on `botsrated>=0.3.1,<0.4`. No guard behavior change from 0.1.0. PyPI 0.1.0 still said the package was not on PyPI.

### 0.1.0
- First published release. Payment-client wrap plus an optional pre-pay node helper. Not a graph runtime.

## llama-stack-botsrated (PyPI)

### 0.1.1
- README long_description refresh. Status names 0.1.1 and `pip install llama-stack-botsrated` with `attach_payment_guard`. Depends on `botsrated>=0.3.1,<0.4`. No guard behavior change from 0.1.0. PyPI 0.1.0 still said the package was not on PyPI. Payment-client wrap only; a before-tool hook stays deferred.

### 0.1.0
- First published release. Payment-client wrap. Llama Stack stays the runtime, the distribution, and the inference server.

## google-adk-botsrated (PyPI)

### 0.1.1
- README long_description refresh. Status names 0.1.1 and `pip install google-adk-botsrated` with `attach_payment_guard`. Depends on `botsrated>=0.3.1,<0.4`. No guard behavior change from 0.1.0. PyPI 0.1.0 still said the package was not on PyPI. Pair-with only; Google ADK stays the agent runtime.

### 0.1.0
- First published release. Payment-client wrap plus an optional before-tool callback. Not an agent runtime.

## crewai-botsrated (PyPI)

### 0.1.1
- README long_description refresh. Status names 0.1.1 and `pip install crewai-botsrated` with `attach_payment_guard`. Depends on `botsrated>=0.3.1,<0.4`. No guard behavior change from 0.1.0. PyPI 0.1.0 still said the package was not on PyPI. Pair-with only; CrewAI stays the crew runtime.

### 0.1.0
- First published release. Payment-client wrap plus an optional before-pay tool hook. Not a crew runtime.

## @botsrated/x402-preflight (npm)

### 0.1.4
- `mcpPaymentApprover(guard, serverUrl, { allowResourceHosts, resourceUrlMismatch: "block" | "warn", onDecision })`,
  strict by default.
- `resource.url` is parsed with `new URL(url.trim())` and a protocol check, so `"  https://evil"` or `"https:evil"`
  cannot skip the host comparison.
- Without AsyncLocalStorage, `currentRequestUrl()` is undefined while more than one paid request is in flight
  (blocked with `requireRequestUrl`).
- `hostOf` drops trailing dots and parses `https:host`. The request-URL check tolerates an apex <-> www redirect.

### 0.1.3
- The guard can take the URL being requested and paid (`guard.wrapFetch`, `payingRequest`, `guard.forRequest`) and
  blocks with `resource_url_mismatch` if the 402 `resource.url` names another host. `policy.requireRequestUrl`.
  `mcpPaymentApprover` looks up the server URL and refuses a `resource.url` on another host.

### 0.1.2
- Paid lookups sign only a quote rebuilt from allowlisted fields.

### 0.1.1
- Paid BotsRated calls refuse Permit2 / approval quotes and payment extensions.

### 0.1.0
- First release: `createPrePaymentGuard` for `@x402/fetch` / `@x402/core`, `mcpPaymentApprover` for `@x402/mcp`,
  and a client.

## @botsrated/ai-sdk (npm)

### 0.1.4
- Not published on npm (waits the npm trusted publisher). README Status names the live package, 0.1.3, which includes `attachPaymentGuard`. Depends on `@botsrated/x402-preflight` `^0.3.0`. No guard behavior change from 0.1.3.

### 0.1.3
- Published on npm on 2026-10-28. `attachPaymentGuard` registers `createPaymentGuard` on the caller's x402 client. Depends on `@botsrated/x402-preflight` `^0.3.0`. Omit `preset` for advice only. Omit `failMode` to stay open. `token` / `BOTSRATED_TOKEN` is sent as `remotePolicy`. A configured token without `normalizeRemotePolicy` raises and is not dropped. The policy decision is not signed.

### 0.1.2
- `botsratedTools()` is typed as `ToolSet`. Paid lookups go through `@botsrated/x402-preflight` 0.1.2 or later.

### 0.1.1
- Examples use `stepCountIs` (AI SDK 5/6/7).

### 0.1.0
- First release: Vercel AI SDK tools for preflight and check.

## Receipt Format (spec/)

- v0.2.1 (draft): updated probe schedules and MCP receipt retention.
- v0.2 (draft): `mcp_probe` receipts for remote MCP servers.
- v0.1 (draft): first version, with published signing keys.
