/**
 * BotsRated payment guard for x402 clients.
 *
 * What it does, and nothing more:
 * - Before your agent signs: looks up facts BotsRated measured about the seller's HOST (only the host name is sent to
 *   botsrated.com) and compares them locally with the payment request. Advice-only by default: it reports facts and
 *   stops a payment only when you choose a blocking policy (e.g. `policies.carefulBuyer`, an alias of `policies.strict`).
 * - While the payload is built: adds a random x402 `payment-identifier` retry key, only when the seller advertises
 *   that extension, through x402's extension mechanism.
 * - After: records the payment locally (never the signature) and offers a read-only on-chain check of whether it
 *   settled once (see ./onchain.ts).
 *
 * Structural limits (enforced by tests in test/c1-no-repay.test.ts):
 * - Every hook goes through an adapter that discards what the hook body returns. Observe-only hooks always resolve
 *   to undefined; the pre-payment hook resolves to undefined or `{ abort: true, reason }`.
 * - The payment-creation-failure hook is never registered. This module never imports a signer, never builds or
 *   sends a payment header, and never asks a client to create a payment payload.
 * - The seller's 402 and the x402 contexts are treated as read-only.
 */
import {
  PAYTO_BASE58_FACT,
  RepeatWindow,
  declaredOutputSchema,
  deliveryFact,
  evaluateDelivery,
  listedAmountOf,
  nonceOf,
  paymentIdentifierOf,
  payToBase58Assessment,
  quoteAboveListingSentence,
  readDeliveryBody,
  repeatFact,
  repeatSighting,
  scheduleDeliveryCheck,
  splitPolicyReasons,
} from "./guard-checks.js";
import { checkPaymentState, rpcListOf, type OnchainOptions, type PaymentRecord, type PaymentState } from "./onchain.js";
import {
  BOTSRATED_BASE_URL,
  DISPUTE_URL,
  USER_AGENT,
  cleanText,
  hostAndPath,
  isAddress,
  isAtomicAmount,
  isBase58Pubkey,
  isBytes32,
  isTxHash,
  canonicalNetwork,
  networkFamily,
  networkLabel,
  normalizePayTo,
  sameObservedNetwork,
  payToFormatFor,
  payToInvalidFact,
  sameSiteHost,
  tryHostOf,
} from "./util.js";

export {
  DELIVERY_CONTENT_TYPES,
  PAYTO_BASE58_FACT,
  QUOTE_ABOVE_LISTING_FACT,
  REPLAY_TESTED,
  REPEAT_WINDOW_MS,
  RepeatWindow,
  declaredOutputSchema,
  deliveryFact,
  DELIVERY_READ_DEADLINE_MS,
  evaluateDelivery,
  payToBase58Assessment,
  quoteAboveListingSentence,
  repeatFact,
  type DeliveryCheck,
  type PayToBase58Assessment,
  type RepeatHit,
  type RepeatSighting,
} from "./guard-checks.js";

export type RuleEffect = "allow" | "warn" | "block";

/** Which facts warn and which stop a payment. Every rule defaults to warn only (warn or info). */
export interface PaymentGuardPolicy {
  /** The payTo is not among the payTos BotsRated's probes recorded for the host. Default "warn". */
  payToMismatch?: RuleEffect;
  /**
   * The payTo is not a valid address for the quote's network: `eip155:*` and the x402 v1 name `base` need a
   * 20-byte hex address; `solana:*` and the x402 v1 name `solana` need a base58 32-byte public key. Other
   * networks are not format-checked (info `network_not_validated`). Default "warn".
   */
  payToInvalid?: RuleEffect;
  /** Same route, quoted amount above the last amount BotsRated recorded. Default "warn". */
  priceAboveObserved?: RuleEffect;
  /** The 402's resource.url names a different host than the URL being paid (checked locally). Default "warn". */
  resourceHostMismatch?: RuleEffect;
  /**
   * The URL being paid is unknown to the guard (the paying fetch is not wrapped with `wrapFetch`), so the host
   * comes only from the seller's own 402. Default "warn"; `policies.strict` blocks.
   */
  paidUrlUnknown?: RuleEffect;
  /** BotsRated has no record of the host. Default "allow" (reported as info). */
  notCovered?: RuleEffect;
  /** BotsRated's data for the host is older than 24 h. Default "allow" (reported as info). */
  stale?: RuleEffect;
  /**
   * The same payment identifier, or the same host, route, amount and nonce, repeats within 60 seconds.
   * Local only. Default "warn". `policies.strict` stays "warn".
   */
  repeatPayment?: RuleEffect;
  /**
   * A Solana payTo is not a base58 32-byte public key. A Base payTo is not judged. Default "warn".
   * `policies.strict` blocks, as it blocks a Base payTo that is not a hex address. Does not change the Base USDC hard rule.
   */
  payToBase58Format?: RuleEffect;
  /**
   * Same route, quoted amount above the listed amount. Default "warn". `policies.strict` stays "warn".
   * A server policy reason with this code uses this effect too.
   */
  quoteAboveListing?: RuleEffect;
  /**
   * BotsRated's probes recorded this host on another network, and hold no record for the network this quote is
   * on, so its payTo cannot be compared (`network_not_observed`). Default "warn"; `policies.strict` blocks.
   * A network that preflight `quotes_by_network` lists is compared with its own record and never matches this rule.
   */
  networkNotObserved?: RuleEffect;
}

const warnPolicy = Object.freeze<Required<PaymentGuardPolicy>>({
  payToMismatch: "warn",
  payToInvalid: "warn",
  priceAboveObserved: "warn",
  resourceHostMismatch: "warn",
  paidUrlUnknown: "warn",
  notCovered: "allow",
  stale: "allow",
  repeatPayment: "warn",
  payToBase58Format: "warn",
  quoteAboveListing: "warn",
  networkNotObserved: "warn",
});

/**
 * Stops a payment when the payTo wasn't observed, is invalid, is on a network the probes did not record, the 402
 * names another host, or the URL being paid is unknown (use `wrapFetch`). A price above the last observed amount still warns. An uncovered or stale host stays
 * informational.
 */
const strictPolicy = Object.freeze<Required<PaymentGuardPolicy>>({
  payToMismatch: "block",
  payToInvalid: "block",
  priceAboveObserved: "warn",
  resourceHostMismatch: "block",
  paidUrlUnknown: "block",
  notCovered: "allow",
  stale: "allow",
  repeatPayment: "warn",
  payToBase58Format: "block",
  quoteAboveListing: "warn",
  networkNotObserved: "block",
});

/** Rule-effect tables. Choosing one is your decision; the zero-config default is `policies.warn`. */
export const policies = Object.freeze({
  /** Warn only: never stops a payment. The default. */
  warn: warnPolicy,
  /** Same effects as {@link policies.carefulBuyer}. */
  strict: strictPolicy,
  /**
   * Friendly alias of {@link policies.strict}.
   * Stops when the payTo wasn't observed, is invalid, the host mismatches, or the paid URL is unknown.
   */
  carefulBuyer: strictPolicy,
});

/** Option bag for {@link createPaymentGuard}. `dry-run-only` logs `wouldBlock` and never stops a payment. */
export interface PaymentGuardPreset {
  policy?: PaymentGuardPolicy;
  dryRun?: boolean;
}

export type PaymentGuardPresetName = "warn" | "carefulBuyer" | "dry-run-only";

/**
 * Named ways to start the guard. Spread one into {@link createPaymentGuard}, or pass its name as `preset`.
 * `carefulBuyer` is the stricter rule table. `dry-run-only` is advice: it does not add a new rule.
 */
export const presets = Object.freeze({
  /** Zero-config behavior, named: warn only. */
  warn: Object.freeze<PaymentGuardPreset>({ policy: policies.warn }),
  /** Stops when the payTo wasn't observed, is invalid, the host mismatches, or the paid URL is unknown. */
  carefulBuyer: Object.freeze<PaymentGuardPreset>({ policy: policies.carefulBuyer }),
  /** Log `wouldBlock`, never stop a payment, add no retry key. The rule table stays {@link policies.warn} unless you pass another. */
  "dry-run-only": Object.freeze<PaymentGuardPreset>({ dryRun: true, policy: policies.warn }),
});

export interface GuardReason {
  /** Fact-only code, e.g. `payto_not_observed`, `payto_invalid`, `network_not_validated`, `network_not_observed`, `price_above_observed`, `not_covered`, `data_stale`, `botsrated_unreachable`, `payment_state_unknown`. */
  code: string;
  effect: "info" | "warn" | "block";
  /** The policy rule that set the effect, when one did. */
  rule?: keyof PaymentGuardPolicy | "failOpen" | "remotePolicy" | "failMode";
  /** One sentence stating a fact. Seller text is never echoed except a parsed host name. */
  fact: string;
}

/** Facts the guard compared: measurements and, when present, a receipt link. No score and no grade. */
export interface GuardFacts {
  covered: boolean;
  host: string;
  knownPayTos: string[];
  listingPayTo?: string;
  observedNetwork?: string;
  observedAmount?: string;
  /** Listed atomic amount for the probed route, when the preflight included one. */
  listedAmount?: string;
  stale?: boolean;
  receiptUrl?: string;
  /**
   * Per-network records from preflight `quotes_by_network`, when present. payTo stays in that network's format
   * (hex lower-case for eip155, base58 exact for solana). A request whose network string is listed here is
   * compared with that record. Host-level fields above keep their meaning for older bodies.
   * This is a local fact comparison. It does not change the Desk hard rule `network_or_asset_not: true`
   * (Base USDC only), which still rejects a Solana quote under every preset. That rule is not in this package.
   * `onchain.ts` still checks Base USDC only.
   */
  quotesByNetwork?: Record<string, { payTo?: string; amount?: string; rotating?: boolean }>;
}

export interface GuardDecision {
  phase: "before_payment" | "payment_response";
  /** "block" only when your policy says so (never in dry-run). */
  action: "allow" | "block";
  /** True in dry-run when the policy would have stopped the payment. */
  wouldBlock: boolean;
  dryRun: boolean;
  host?: string;
  reasons: GuardReason[];
  /** The rule that stopped (or in dry-run would have stopped) the payment. */
  policyRule?: string;
  facts?: GuardFacts;
  disputeUrl: string;
  /** Human-readable summary, built only from facts and parsed host names. */
  message: string;
  /**
   * Kept when a remote policy response sends them. `remote_decision` is null when that check returned no decision
   * (it is never filled in as a pass).
   */
  decided_by?: string;
  not_a_botsrated_rating?: boolean;
  policy_version?: string;
  remote_decision?: "pass" | "warn" | "block" | null;
}

export type PreflightFn = (host: string) => Promise<{ found: boolean; body: Record<string, any> }>;

export interface PaymentGuardOptions {
  /**
   * Named preset: `warn` (warn only), `carefulBuyer` (same stops as `policies.strict`), or `dry-run-only`
   * (log `wouldBlock`, never stop a payment). `dry-run-only` forces dry-run even when `dryRun` is also passed.
   * An explicit `policy` replaces the preset's rule table field by field. The zero-config default is `warn`.
   */
  preset?: PaymentGuardPresetName;
  /** Which facts warn or stop a payment. Default {@link policies.warn} (warn only). */
  policy?: PaymentGuardPolicy;
  /**
   * Log decisions and change nothing: no payment is stopped and no retry key is added.
   * Ignored when `preset` is `dry-run-only` (that preset always dry-runs).
   */
  dryRun?: boolean;
  /** Call BotsRated's hosted preflight (a $0.01 live lookup). Default true. With false, nothing is sent to botsrated.com. */
  hosted?: boolean;
  /** When BotsRated can't be reached (or the guard itself errors): true allows the payment (default), false stops it. */
  failOpen?: boolean;
  /** Add an x402 `payment-identifier` retry key when the seller advertises the extension. Default true. */
  retryKey?: boolean;
  /** Read-only on-chain check settings, or false to disable `paymentState`. */
  onchain?: OnchainOptions | false;
  /** Default https://botsrated.com. */
  baseUrl?: string;
  /** Fetch used for the hosted preflight. Default global fetch. */
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
  /**
   * Hosted preflight and policy-check timeout. Default 3000 ms.
   * Values above 10 s are clamped. A non-finite or negative value uses the default.
   */
  timeoutMs?: number;
  /** Preflight cache per host. Default 300 000 ms. */
  cacheTtlMs?: number;
  /** Replace the hosted lookup, e.g. `(h) => botsRatedClient.preflight(h)` to share one cache. Receives a host name only. */
  preflight?: PreflightFn;
  /** Receives every decision. Errors thrown here are ignored. */
  onDecision?: (decision: GuardDecision) => void;
  /**
   * Optional private policy check. Before paying, POST /v1/policy/check with the host and quote.
   * A remote block stops the payment. HTTP 503, 429, 404, a timeout, or `decision: null` follows `failMode` and is never read as a pass.
   * 503, 429 and a timeout also open a short in-process circuit (`Retry-After`, else 5 s, at most 60 s) so later hosted lookups skip.
   * `fail_mode` and `base_url` are accepted as aliases. Unset: local rules only.
   */
  remotePolicy?: RemotePolicyOptions;
}

/** Minimal shape of an `@x402/core` x402Client used by {@link PaymentGuard.install}. */
export interface X402HookTarget {
  onBeforePaymentCreation(hook: (ctx: any) => Promise<void | { abort: true; reason: string }>): unknown;
  onAfterPaymentCreation(hook: (ctx: any) => Promise<void>): unknown;
  onPaymentResponse?(hook: (ctx: any) => Promise<void>): unknown;
  registerExtension?(ext: { key: string; enrichPaymentPayload: (payload: any, paymentRequired: any) => Promise<any> }): unknown;
}

export interface PaymentGuard {
  readonly options: Readonly<PaymentGuardOptions>;
  /** Hook adapters. Observe-only ones always resolve to undefined. */
  readonly hooks: {
    beforePaymentCreation(ctx: any): Promise<void | { abort: true; reason: string }>;
    afterPaymentCreation(ctx: any): Promise<void>;
    paymentResponse(ctx: any): Promise<void>;
  };
  /** The `payment-identifier` client extension (register with `x402Client.registerExtension`). */
  readonly extension: { key: "payment-identifier"; enrichPaymentPayload(payload: any, paymentRequired: any): Promise<any> };
  /** Registers the hooks (and the retry-key extension unless dry-run or `retryKey: false`) on an x402Client. Never registers a failure hook. */
  install<T extends X402HookTarget>(client: T): T;
  /** Wraps a paying fetch (e.g. `wrapFetchWithPayment(fetch, client)`) so the guard knows the URL being paid. */
  wrapFetch<F extends (input: any, init?: any) => Promise<Response>>(fetchWithPayment: F): F;
  /** Runs `fn` as one logical operation: a retried payment inside the same operation reuses its retry key. */
  operation<R>(operationKey: string, fn: () => Promise<R>): Promise<R>;
  /** Payments seen being created (newest last). No signatures. */
  records(): PaymentRecord[];
  /** Read-only on-chain state of a payment: "settled", "unknown" (wait) or "expired_unsettled". Never pays or retries. */
  paymentState(ref: PaymentRecord | { payTo: string; nonce: string }): Promise<PaymentState>;
  /** Last `policy_version` seen on a remote policy response, if one was set. */
  remotePolicyVersion(): string | undefined;
}

// ---------------------------------------------------------------------------------------------------------------
// Per-request context (URL being paid, operation key). AsyncLocalStorage where the runtime has it synchronously.
interface Ctx {
  requestUrl?: string;
  operationKey?: string;
  /** Set once a payment payload was created inside this wrapped request. */
  paid?: boolean;
  outputSchema?: Record<string, unknown>;
}
interface Als<T> {
  run<R>(store: T, fn: () => R): R;
  getStore(): T | undefined;
}
const als: Als<Ctx> | undefined = (() => {
  try {
    const mod = (globalThis as any).process?.getBuiltinModule?.("node:async_hooks");
    return mod?.AsyncLocalStorage ? (new mod.AsyncLocalStorage() as Als<Ctx>) : undefined;
  } catch {
    return undefined;
  }
})();
const currentCtx = (): Ctx => als?.getStore() ?? {};
const runWith = <R>(patch: Ctx, fn: () => Promise<R>): Promise<R> => (als ? als.run({ ...currentCtx(), ...patch }, fn) : fn());

function requestUrlOf(input: unknown): string | undefined {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  const u = (input as { url?: unknown })?.url;
  return typeof u === "string" ? u : undefined;
}

// ---------------------------------------------------------------------------------------------------------------
// C1 adapters: the value a hook body returns is discarded.

/** Observe-only adapter: runs `body`, swallows errors, and always resolves to undefined. */
export function observeOnly<C>(body: (ctx: C) => unknown): (ctx: C) => Promise<void> {
  return async (ctx: C): Promise<void> => {
    try {
      await body(ctx);
    } catch {
      /* observe-only: never affects the payment flow */
    }
    return undefined;
  };
}

/** Pre-payment adapter: resolves to undefined or exactly `{ abort: true, reason }` (a capped string). Nothing else. */
export function abortOnly<C>(body: (ctx: C) => Promise<{ stop: boolean; reason: string }>): (ctx: C) => Promise<void | { abort: true; reason: string }> {
  return async (ctx: C) => {
    let stop = false;
    let reason = "";
    try {
      const r = await body(ctx);
      stop = r?.stop === true;
      reason = typeof r?.reason === "string" ? r.reason : "";
    } catch {
      stop = false;
    }
    return stop ? { abort: true as const, reason: cleanText(reason || "Payment stopped by your payment policy.", 700) } : undefined;
  };
}

// ---------------------------------------------------------------------------------------------------------------

const MEASUREMENT_NOTE = "This is a measurement, not a finding about the seller.";

/** Facts read from a preflight body, sanitized: addresses validated, text capped, only botsrated.com receipt URLs. */
export function guardFactsFrom(body: Record<string, any>, host: string): GuardFacts {
  const b = body && typeof body === "object" ? body : {};
  const probe = (b.latest_probe && typeof b.latest_probe === "object" ? b.latest_probe : b.receipts?.[0]) ?? {};
  const measured = b.measured ?? {};
  const listing = b.listing ?? {};
  const network = probe.live_network ?? listing.network;
  // Known payTos follow the recorded network. Untagged records stay hex, as before.
  const payToOk = (p: unknown): p is string => (networkFamily(network) ? payToFormatFor(network, p) === "ok" : isAddress(p));
  const payTos = [probe.live_payTo, measured.last_quoted_payTo].filter(payToOk).map(normalizePayTo);
  const receipt = typeof probe.receipt_url === "string" ? probe.receipt_url : undefined;
  const receiptHost = tryHostOf(receipt);
  const amount = probe.live_amount ?? measured.last_quoted_amount_atomic;
  // Per-network records. Only a known family with a well-formed payTo is kept. Cap 16 keys, in body order.
  const qbn: Record<string, { payTo?: string; amount?: string; rotating?: boolean }> = {};
  if (b.quotes_by_network && typeof b.quotes_by_network === "object" && !Array.isArray(b.quotes_by_network)) {
    for (const [net, q] of Object.entries(b.quotes_by_network as Record<string, any>).slice(0, 16)) {
      if (!networkFamily(net) || !q || typeof q !== "object") continue;
      const okPay = payToFormatFor(net, q.payTo) === "ok";
      qbn[cleanText(net, 40)] = {
        ...(okPay ? { payTo: normalizePayTo(q.payTo) } : {}),
        ...(isAtomicAmount(q.amount_atomic) ? { amount: q.amount_atomic } : {}),
        ...(q.payto_pattern === "rotating_per_request" ? { rotating: true } : {}),
      };
    }
  }
  return {
    covered: b.found !== false,
    host,
    knownPayTos: [...new Set(payTos)],
    listingPayTo: payToOk(listing.payTo) ? normalizePayTo(listing.payTo) : undefined,
    observedNetwork: typeof network === "string" ? cleanText(network, 40) : undefined,
    observedAmount: isAtomicAmount(amount) ? amount : undefined,
    ...(listedAmountOf(b) ? { listedAmount: listedAmountOf(b) } : {}),
    stale: b.freshness?.stale === true,
    receiptUrl: receipt && receiptHost && sameSiteHost(receiptHost, "botsrated.com") && /^https:\/\//.test(receipt) ? cleanText(receipt, 200) : undefined,
    ...(Object.keys(qbn).length ? { quotesByNetwork: qbn } : {}),
    ...(hostAndPath(probe.url ?? b.route_probed?.url) ? { _probed: hostAndPath(probe.url ?? b.route_probed?.url) } : {}),
  } as GuardFacts;
}

const RULE_TO_EFFECT = (e: RuleEffect | undefined, fallback: GuardReason["effect"]): GuardReason["effect"] =>
  e === "block" ? "block" : e === "warn" ? "warn" : e === "allow" ? "info" : fallback;

function summarize(d: Omit<GuardDecision, "message">): string {
  const stopping = d.reasons.find((r) => r.effect === "block");
  const hostPart = d.host ? ` for ${d.host}` : "";
  if (stopping) {
    const lead = d.dryRun ? `Dry run: your payment policy would stop this payment${hostPart}` : `Payment stopped by your payment policy`;
    const receipt = d.facts?.receiptUrl ? ` Receipt: ${d.facts.receiptUrl}.` : "";
    return `${lead} (rule: ${stopping.rule ?? stopping.code}). Fact: ${stopping.fact}${receipt} ${MEASUREMENT_NOTE} Dispute: ${d.disputeUrl}`;
  }
  const notes = d.reasons.filter((r) => r.effect === "warn");
  if (notes.length) return `Payment guard note${hostPart}: ${notes.map((r) => `${r.code}: ${r.fact}`).join(" ")} ${MEASUREMENT_NOTE} Dispute: ${d.disputeUrl}`;
  if (d.phase === "before_payment" && !d.facts) return `Payment guard${hostPart}: ${noFactsNote(d.reasons)}`;
  return `Payment guard: no policy rule matched${hostPart}.`;
}

/** Said when no BotsRated lookup happened, so "no rule matched" is not read as "checked and fine". */
function noFactsNote(reasons: GuardReason[]): string {
  const has = (c: string) => reasons.some((r) => r.code === c);
  if (has("botsrated_unreachable")) return "BotsRated's preflight could not be reached; no seller facts were checked.";
  if (has("hosted_off")) return "hosted checks are off (hosted: false); no seller facts were checked.";
  if (has("botsrated_payment")) return "this is a payment to BotsRated; no seller facts were checked.";
  return "no seller facts were checked.";
}

/**
 * Pure, local comparison of one payment option with BotsRated facts.
 * When `quotesByNetwork` has this request's network string, that record is the one compared (its payTo, its amount).
 * A body without `quotes_by_network` keeps the earlier family check: a known-family payTo is compared, any other
 * format is not. This does not override `network_or_asset_not: true` (Base USDC only) on Desk. That hard rule is
 * not in this package, and a Solana quote remains outside what this package will settle.
 */
function quoteRecord<T>(quotes: Record<string, T>, network: string): T | undefined {
  if (Object.prototype.hasOwnProperty.call(quotes, network)) return quotes[network];
  const want = canonicalNetwork(network);
  for (const [key, value] of Object.entries(quotes)) {
    if (canonicalNetwork(key) === want) return value;
  }
  return undefined;
}

export function evaluateFacts(facts0: GuardFacts, req: { payTo?: unknown; amount?: unknown; network?: unknown }, paidUrl: string | undefined, policy: PaymentGuardPolicy): GuardReason[] {
  const p = { ...policies.warn, ...policy };
  const out: GuardReason[] = [];
  const add = (code: string, rule: keyof PaymentGuardPolicy | undefined, effect: GuardReason["effect"], fact: string) => {
    out.push({ code, effect, ...(rule ? { rule } : {}), fact });
  };
  const network = typeof req.network === "string" ? cleanText(req.network, 40) : "";
  const perNet = network && facts0.quotesByNetwork ? quoteRecord(facts0.quotesByNetwork, network) : undefined;
  const facts: GuardFacts = perNet
    ? { ...facts0, knownPayTos: perNet.payTo ? [perNet.payTo] : [], observedNetwork: network, observedAmount: perNet.amount, listingPayTo: undefined }
    : facts0;
  if (perNet?.rotating) add("payto_rotating", undefined, "info", `BotsRated's probes recorded ${facts.host} quoting a new payTo on (nearly) every request on ${networkLabel(network)}; the payTo is not compared.`);
  // A 20-byte hex payTo is compared on any network string, including a missing one. A base58 public key is
  // compared when the quote is on a solana-family network. Other formats are not compared.
  const payTo = isAddress(req.payTo) ? req.payTo.toLowerCase() : networkFamily(network) === "solana" && isBase58Pubkey(req.payTo) ? req.payTo : undefined;
  if (!facts.covered) {
    add("not_covered", "notCovered", RULE_TO_EFFECT(p.notCovered, "info"), `BotsRated has no probe record for ${facts.host}.`);
    return out;
  }
  const quoteFamily = networkFamily(network);
  const knownFamily = facts.observedNetwork ? networkFamily(facts.observedNetwork) : "eip155";
  const hasKnown = facts.knownPayTos.length > 0 || !!facts.listingPayTo;
  if (facts.observedNetwork && network && !sameObservedNetwork(facts.observedNetwork, network)) {
    add("network_not_observed", "networkNotObserved", RULE_TO_EFFECT(p.networkNotObserved, "warn"), `BotsRated's probes recorded ${facts.host} on ${facts.observedNetwork}, not on ${networkLabel(network)}.`);
  } else if (!facts.observedNetwork && hasKnown && quoteFamily !== undefined && quoteFamily !== knownFamily) {
    add("network_not_observed", "networkNotObserved", RULE_TO_EFFECT(p.networkNotObserved, "warn"), `the payTo addresses BotsRated's probes recorded for ${facts.host} are eip155 addresses, not ${networkLabel(network)} addresses.`);
  } else if (payTo && !perNet?.rotating) {
    if (facts.knownPayTos.length > 0 && !facts.knownPayTos.includes(payTo)) {
      add(
        "payto_not_observed",
        "payToMismatch",
        RULE_TO_EFFECT(p.payToMismatch, "warn"),
        `the payTo in this payment request is not among the payTo addresses BotsRated's probes recorded for ${facts.host} on ${facts.observedNetwork ?? (network || "this network")}.`,
      );
    } else if (facts.knownPayTos.length === 0 && facts.listingPayTo) {
      if (payTo === facts.listingPayTo) {
        add("payto_listing_only", undefined, "info", `the payTo matches ${facts.host}'s directory listing; BotsRated's probes have not recorded a payTo for ${facts.host} yet.`);
      } else {
        add(
          "payto_not_observed",
          "payToMismatch",
          RULE_TO_EFFECT(p.payToMismatch, "warn"),
          `the payTo in this payment request differs from the payTo in ${facts.host}'s directory listing; BotsRated's probes have not recorded a payTo for ${facts.host} yet.`,
        );
      }
    }
  }
  const probed = (facts as any)._probed as { host: string; path: string } | undefined;
  const paid = hostAndPath(paidUrl);
  if (facts.observedAmount && isAtomicAmount(req.amount) && probed && paid && probed.host === paid.host && probed.path === paid.path && BigInt(req.amount) > BigInt(facts.observedAmount)) {
    add(
      "price_above_observed",
      "priceAboveObserved",
      RULE_TO_EFFECT(p.priceAboveObserved, "warn"),
      `the quoted amount (${req.amount} atomic units) is above the last amount BotsRated recorded on this route (${facts.observedAmount}).`,
    );
  }
  if (facts.listedAmount && isAtomicAmount(req.amount) && probed && paid && probed.host === paid.host && probed.path === paid.path && BigInt(req.amount) > BigInt(facts.listedAmount)) {
    add(
      "quote_above_listing",
      "quoteAboveListing",
      RULE_TO_EFFECT(p.quoteAboveListing, "warn"),
      quoteAboveListingSentence(String(req.amount), facts.listedAmount),
    );
  }
  if (facts.stale) add("data_stale", "stale", RULE_TO_EFFECT(p.stale, "info"), `BotsRated's latest probe of ${facts.host} is older than 24 hours.`);
  return out;
}

function randomId(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return "pay_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------------------------------------------------------------------------------------------------------------
// Remote policy. The client enforces. A missing decision is never turned into a pass.

/** Customer private policy check. `failMode` is required (`open` or `closed`). `baseUrl` defaults to https://botsrated.com. */
export interface RemotePolicyOptions {
  token: string;
  /** Canonical name. `fail_mode` is accepted as an alias. */
  failMode?: "open" | "closed";
  fail_mode?: "open" | "closed";
  /** Canonical name. `base_url` is accepted as an alias. Default https://botsrated.com. */
  baseUrl?: string;
  base_url?: string;
}

export interface NormalizedRemotePolicy {
  token: string;
  failMode: "open" | "closed";
  baseUrl: string;
}

export interface RemotePolicyEffect {
  /** Set only when the server named pass, warn or block. Null means no decision. */
  decision: "pass" | "warn" | "block" | null;
  effect?: "info" | "warn" | "block";
  code?: string;
  fact?: string;
  decided_by?: string;
  not_a_botsrated_rating?: boolean;
  policy_version?: string;
  /**
   * Set when a warn or pass names `quote_above_listing`. The guard applies the local `quoteAboveListing` effect.
   * A server block on that reason is returned as `effect: "block"` and `code: "quote_above_listing"` instead, so a local allow cannot clear it.
   */
  quoteAboveListingFact?: string;
}

function asciiLabel(text: string, extra: string): boolean {
  return [...text].every((c) => {
    const n = c.charCodeAt(0);
    return n < 128 && ((n >= 48 && n <= 57) || (n >= 65 && n <= 90) || (n >= 97 && n <= 122) || extra.includes(c));
  });
}

function tokenOk(token: string): boolean {
  return token.length > 0 && token.length <= 4096 && [...token].every((c) => {
    const n = c.charCodeAt(0);
    return n >= 33 && n <= 126;
  });
}

function versionOf(value: unknown): string | undefined {
  if (typeof value === "boolean" || value === null || value === undefined) return undefined;
  const text = typeof value === "number" && Number.isSafeInteger(value) ? String(value) : typeof value === "string" ? value.trim() : "";
  if (!text || text.length > 80 || !asciiLabel(text, "._:-")) return undefined;
  return text;
}

/** Accepts `failMode` or `fail_mode`, and `baseUrl` or `base_url`. */
export function normalizeRemotePolicy(value: RemotePolicyOptions): NormalizedRemotePolicy {
  let token = typeof value?.token === "string" ? value.token : "";
  if (token.toLowerCase().startsWith("bearer ")) token = token.slice(7).trim();
  if (!tokenOk(token)) throw new TypeError("remotePolicy.token must be a non-empty bearer token without whitespace.");
  if (value.failMode !== undefined && value.fail_mode !== undefined && value.failMode !== value.fail_mode) {
    throw new TypeError("remotePolicy.failMode and fail_mode disagree.");
  }
  const failMode = value.failMode ?? value.fail_mode;
  if (failMode !== "open" && failMode !== "closed") throw new TypeError('remotePolicy.failMode must be "open" or "closed".');
  if (value.baseUrl !== undefined && value.base_url !== undefined && value.baseUrl !== value.base_url) {
    throw new TypeError("remotePolicy.baseUrl and base_url disagree.");
  }
  const baseUrl = originOf(value.baseUrl ?? value.base_url ?? BOTSRATED_BASE_URL);
  return { token, failMode, baseUrl };
}

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Origin only. A path on `baseUrl` is not a prefix (the check path is always `/v1/policy/check`). */
function originOf(baseUrl: string): string {
  if (typeof baseUrl !== "string" || /\s/.test(baseUrl)) throw new TypeError("remotePolicy.baseUrl must be an http(s) URL.");
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new TypeError("remotePolicy.baseUrl must be an http(s) URL.");
  }
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) {
    throw new TypeError("remotePolicy.baseUrl must be an http(s) URL.");
  }
  // The policy check carries a bearer token, so it goes over https. Plain http is kept for a local test server only.
  if (url.protocol === "http:" && !LOOPBACK_HOSTS.has(url.hostname)) {
    throw new TypeError("remotePolicy.baseUrl must use https (http is accepted for localhost only).");
  }
  return url.origin;
}

/**
 * Quote fields sent to `/v1/policy/check`: payTo, amount, asset, network. Nothing else.
 * payTo is included for a 20-byte hex address, and for a base58 32-byte public key when the network family is solana
 * (`solana:*` or the x402 v1 name `solana`). The base58 value is sent exact, not lower-cased. A Solana asset mint
 * is not added: `asset` stays a 20-byte hex address. Sending this quote does not lift the Desk hard rule
 * `network_or_asset_not: true` (Base USDC only).
 */
export function policyQuote(req: { payTo?: unknown; amount?: unknown; asset?: unknown; network?: unknown } | null | undefined): Record<string, string> {
  const quote: Record<string, string> = {};
  if (networkFamily(req?.network) === "solana" && isBase58Pubkey(req?.payTo)) quote.payTo = String(req?.payTo);
  else if (isAddress(req?.payTo)) quote.payTo = String(req?.payTo);
  const amount = typeof req?.amount === "bigint" ? req.amount.toString() : typeof req?.amount === "number" && Number.isSafeInteger(req.amount) ? String(req.amount) : req?.amount;
  if (isAtomicAmount(amount)) quote.amount = String(amount);
  if (isAddress(req?.asset)) quote.asset = String(req?.asset);
  if (typeof req?.network === "string" && req.network.trim()) quote.network = cleanText(req.network, 40);
  return quote;
}

function framingOf(body: unknown): { decided_by?: string; not_a_botsrated_rating?: boolean; policy_version?: string } {
  if (!body || typeof body !== "object") return {};
  const b = body as Record<string, unknown>;
  const decided = typeof b.decided_by === "string" ? b.decided_by.trim() : "";
  const version = versionOf(b.policy_version);
  return {
    ...(decided && decided.length <= 80 && asciiLabel(decided, "_.:-") ? { decided_by: decided } : {}),
    ...(typeof b.not_a_botsrated_rating === "boolean" ? { not_a_botsrated_rating: b.not_a_botsrated_rating } : {}),
    ...(version ? { policy_version: version } : {}),
  };
}

/** pass, warn or block. `allow` is read as pass. Any other label, including null, is no decision. */
function namedDecision(body: unknown): "pass" | "warn" | "block" | null {
  if (!body || typeof body !== "object" || !Object.prototype.hasOwnProperty.call(body, "decision")) return null;
  const raw = (body as Record<string, unknown>).decision;
  if (typeof raw !== "string") return null;
  const key = raw.trim().toLowerCase();
  if (key === "block") return "block";
  if (key === "warn") return "warn";
  if (key === "pass" || key === "allow") return "pass";
  return null;
}

/** Map a policy-check response. 503, 429, 404, transport failure and `decision: null` use `failMode`. A non-2xx body is never a pass. */
export function interpretPolicyBody(status: number | null, body: unknown, failMode: "open" | "closed", host: string): RemotePolicyEffect {
  const framing = framingOf(body);
  const split = splitPolicyReasons(body);
  const quote = split.quoteFact ? { quoteAboveListingFact: split.quoteFact } : {};
  if (status !== null && status >= 200 && status < 300) {
    const decision = namedDecision(body);
    const onlyQuote = !!split.quoteFact && split.hasReasons && !split.otherWarnOrBlock;
    // A server block stays a block. The specific code is kept so it is not rewritten as remote_policy, and the local setting cannot clear it.
    if (onlyQuote && (decision === "block" || split.quoteBlocks)) {
      return { decision: "block", effect: "block", code: "quote_above_listing", fact: split.quoteFact, ...framing };
    }
    if (decision === "block" && !onlyQuote) return { decision, effect: "block", code: "remote_policy", fact: `your policy returned block for ${host}.`, ...quote, ...framing };
    if (decision === "warn" && !onlyQuote) return { decision, effect: "warn", code: "remote_policy", fact: `your policy returned warn for ${host}.`, ...quote, ...framing };
    if (decision === "block" || decision === "warn" || decision === "pass") return { decision, ...quote, ...framing };
  }
  return {
    decision: null,
    effect: failMode === "closed" ? "block" : "info",
    code: "remote_policy_unavailable",
    fact: `your policy check returned no decision; fail_mode is ${failMode}.`,
    ...framing,
  };
}

/** Default hosted preflight and policy-check timeout. */
export const DEFAULT_HOSTED_TIMEOUT_MS = 3_000;
/** Hard cap for `timeoutMs`. Callers cannot hang the attach path past this. */
export const MAX_HOSTED_TIMEOUT_MS = 10_000;
/** Circuit wait when a 503/429 omits `Retry-After`, or the lookup times out. */
export const DEFAULT_HOSTED_CIRCUIT_MS = 5_000;
/** Longest wait a `Retry-After` may open. */
export const MAX_HOSTED_CIRCUIT_MS = 60_000;

const hostedCircuits = new Map<string, number>();

/** Seconds for one hosted lookup. Non-finite or negative values use the default. Above {@link MAX_HOSTED_TIMEOUT_MS} is that cap. */
export function clampHostedTimeoutMs(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return DEFAULT_HOSTED_TIMEOUT_MS;
  return Math.min(value, MAX_HOSTED_TIMEOUT_MS);
}

/** Clears the in-process hosted-lookup circuit. The next lookup calls BotsRated again. */
export function resetHostedLookupCircuit(): void {
  hostedCircuits.clear();
}

function hostedOriginOf(baseUrl: string): string {
  try {
    return new URL(baseUrl).origin;
  } catch {
    return baseUrl;
  }
}

function hostedCircuitOpen(origin: string, now = Date.now()): boolean {
  return now < (hostedCircuits.get(origin) ?? 0);
}

function clampCircuitMs(ms: number): number {
  if (!Number.isFinite(ms) || ms < 0) return DEFAULT_HOSTED_CIRCUIT_MS;
  return Math.min(ms, MAX_HOSTED_CIRCUIT_MS);
}

/** `Retry-After` delta-seconds or HTTP-date. Missing or unreadable values use the short default. */
function retryAfterMs(header: string | null, now: number): number {
  if (!header) return DEFAULT_HOSTED_CIRCUIT_MS;
  const text = header.trim();
  if (!text) return DEFAULT_HOSTED_CIRCUIT_MS;
  // Delta-seconds may be a list. An HTTP-date has a comma after the weekday, so only split digit values.
  const delta = text.split(",")[0]?.trim() ?? "";
  if (/^\d+$/.test(delta)) return clampCircuitMs(Number(delta) * 1000);
  const when = Date.parse(text);
  if (Number.isFinite(when)) return clampCircuitMs(Math.max(0, when - now));
  return DEFAULT_HOSTED_CIRCUIT_MS;
}

function openHostedCircuit(origin: string, retryAfter: string | null, now = Date.now()): void {
  const until = now + retryAfterMs(retryAfter, now);
  const prev = hostedCircuits.get(origin) ?? 0;
  if (until > prev) hostedCircuits.set(origin, until);
}

export async function requestPolicyCheck(args: {
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  baseUrl: string;
  token: string;
  host: string;
  quote: Record<string, string>;
  timeoutMs: number;
  failMode: "open" | "closed";
}): Promise<RemotePolicyEffect> {
  const origin = hostedOriginOf(args.baseUrl);
  if (hostedCircuitOpen(origin)) return interpretPolicyBody(null, {}, args.failMode, args.host);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), clampHostedTimeoutMs(args.timeoutMs));
  try {
    const res = await args.fetch(`${args.baseUrl}/v1/policy/check`, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "user-agent": USER_AGENT,
        authorization: `Bearer ${args.token}`,
      },
      body: JSON.stringify({ host: args.host, quote: args.quote }),
      signal: ctrl.signal,
      redirect: "error",
    });
    // Overload is a miss. Read Retry-After before the body so a slow body cannot hide it.
    if (res.status === 503 || res.status === 429) openHostedCircuit(origin, res.headers.get("retry-after"));
    const text = await res.text();
    let body: unknown = {};
    try {
      body = text.length <= 1_000_000 ? JSON.parse(text) : {};
    } catch {
      body = {};
    }
    return interpretPolicyBody(res.status, body, args.failMode, args.host);
  } catch {
    if (ctrl.signal.aborted) openHostedCircuit(origin, null);
    return interpretPolicyBody(null, {}, args.failMode, args.host);
  } finally {
    clearTimeout(timer);
  }
}

function presetOf(name: PaymentGuardPresetName): PaymentGuardPreset {
  if (!Object.hasOwn(presets, name)) {
    throw new RangeError(`Unknown payment guard preset "${String(name)}". Expected warn, carefulBuyer, or dry-run-only.`);
  }
  return presets[name];
}

/** Creates a payment guard. Zero-config: warn only (`policies.warn`), hosted host-name lookup, fail-open, retry key where advertised. */
export function createPaymentGuard(options: PaymentGuardOptions = {}): PaymentGuard {
  const opts: PaymentGuardOptions = { ...options };
  if (opts.onchain) rpcListOf(opts.onchain); // configuration errors (more than 3 RPCs) surface here, not mid-payment
  const named = opts.preset !== undefined ? presetOf(opts.preset) : undefined;
  const policy: PaymentGuardPolicy = { ...policies.warn, ...(named?.policy ?? {}), ...(opts.policy ?? {}) };
  // `dry-run-only` forces advice: log wouldBlock, never stop a payment, even if dryRun is also passed as false.
  const dryRun = opts.preset === "dry-run-only" ? true : opts.dryRun === true;
  const hosted = opts.hosted !== false;
  const failOpen = opts.failOpen !== false;
  const retryKeyOn = opts.retryKey !== false && !dryRun;
  const baseUrl = (opts.baseUrl ?? BOTSRATED_BASE_URL).replace(/\/+$/, "");
  const remote = opts.remotePolicy ? normalizeRemotePolicy(opts.remotePolicy) : undefined;
  let cachedPolicyVersion: string | undefined;
  const ownHost = tryHostOf(baseUrl) ?? "botsrated.com";
  const ttl = opts.cacheTtlMs ?? 300_000;
  const timeoutMs = clampHostedTimeoutMs(opts.timeoutMs);
  const cache = new Map<string, { at: number; value: { found: boolean; body: Record<string, any> } }>();
  const records = new Map<string, PaymentRecord & { expiresAt: number }>();
  const retryKeys = new Map<string, { id: string; expiresAt: number }>();
  const repeats = new RepeatWindow();

  const emit = (d: GuardDecision) => {
    try {
      opts.onDecision?.(d);
    } catch {
      /* caller callback errors are ignored */
    }
  };

  const origin = hostedOriginOf(baseUrl);
  const hostedPreflight: PreflightFn = async (host) => {
    const hit = cache.get(host);
    if (hit && Date.now() - hit.at < ttl) return hit.value;
    // An open circuit is a miss. It is not a pass, and it does not fetch the seller or botsrated.com.
    if (hostedCircuitOpen(origin)) throw new Error("hosted_circuit_open");
    const f = opts.fetch ?? ((i: string, init?: RequestInit) => fetch(i, init));
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      // Host name only: never the path, query, wallet, amount, tx hash or payment header.
      const res = await f(`${baseUrl}/v1/preflight?url=${encodeURIComponent(host)}`, {
        headers: { accept: "application/json", "user-agent": USER_AGENT },
        signal: ctrl.signal,
        redirect: "error",
      });
      if (res.status === 503 || res.status === 429) {
        openHostedCircuit(origin, res.headers.get("retry-after"));
        throw new Error(`HTTP ${res.status}`);
      }
      const text = await res.text();
      let body: Record<string, any> = {};
      try {
        body = text.length <= 1_000_000 ? JSON.parse(text) : {};
      } catch {
        body = {};
      }
      let value: { found: boolean; body: Record<string, any> };
      if (res.status === 404 && body?.error?.code === "host_not_covered") value = { found: false, body: { found: false } };
      else if (!res.ok) throw new Error(`HTTP ${res.status}`);
      else value = { found: body.found !== false, body };
      if (ttl > 0) cache.set(host, { at: Date.now(), value });
      return value;
    } catch (err) {
      if (ctrl.signal.aborted) openHostedCircuit(origin, null);
      throw err;
    } finally {
      clearTimeout(t);
    }
  };
  const lookup: PreflightFn = opts.preflight ?? hostedPreflight;

  const finish = (partial: Omit<GuardDecision, "message" | "action" | "wouldBlock" | "dryRun" | "disputeUrl" | "policyRule">): GuardDecision => {
    const stopping = partial.reasons.find((r) => r.effect === "block");
    const base = {
      ...partial,
      action: (stopping && !dryRun ? "block" : "allow") as GuardDecision["action"],
      wouldBlock: !!stopping,
      dryRun,
      disputeUrl: DISPUTE_URL,
      ...(stopping ? { policyRule: stopping.rule ?? stopping.code } : {}),
    };
    return { ...base, message: summarize(base) };
  };

  async function beforeBody(ctx: any): Promise<{ stop: boolean; reason: string }> {
    let decision: GuardDecision;
    try {
      decision = await decideBefore(ctx);
    } catch {
      decision = finish({
        phase: "before_payment",
        reasons: [{ code: "hook_error", effect: failOpen ? "info" : "block", rule: "failOpen", fact: "the payment guard could not evaluate this payment." }],
      });
    }
    emit(decision);
    return { stop: decision.action === "block", reason: decision.message };
  }

  async function decideBefore(ctx: any): Promise<GuardDecision> {
    const pr = ctx?.paymentRequired ?? {};
    const req = ctx?.selectedRequirements ?? {};
    const reasons: GuardReason[] = [];
    const requestUrl = currentCtx().requestUrl;
    const requestHost = tryHostOf(requestUrl);
    const resourceUrl = typeof pr?.resource?.url === "string" ? pr.resource.url : undefined;
    const claimedHost = resourceUrl !== undefined ? (hostAndPath(resourceUrl)?.host ?? undefined) : undefined;
    const host = requestHost ?? claimedHost;
    // Local check: the 402's resource.url must name the host being paid (apex <-> www tolerated). Never sent anywhere.
    if (requestHost && resourceUrl !== undefined && (!claimedHost || !sameSiteHost(claimedHost, requestHost))) {
      reasons.push({
        code: "resource_host_mismatch",
        effect: RULE_TO_EFFECT(policy.resourceHostMismatch, "warn"),
        rule: "resourceHostMismatch",
        fact: claimedHost
          ? `the 402's resource.url names ${claimedHost}, not ${requestHost}, the host being paid.`
          : `the 402's resource.url is not an http(s) URL; the host being paid is ${requestHost}.`,
      });
    }
    if (!requestHost) {
      // M4-R1: without the real request URL the only host is the seller's own claim in the 402, so it never
      // decides which checks are skipped.
      reasons.push({
        code: "paid_url_unknown",
        effect: RULE_TO_EFFECT(policy.paidUrlUnknown, "warn"),
        rule: "paidUrlUnknown",
        fact: "the URL being paid is unknown to the guard (the paying fetch is not wrapped with guard.wrapFetch); the host named in the 402 is only the seller's claim.",
      });
    }
    // payTo format follows the quote network (eip155 and v1 `base`: hex; solana and v1 `solana`: base58 32 bytes).
    // Any other network is reported and is not stopped for format alone.
    const payToFormat = payToFormatFor(req?.network, req?.payTo);
    // A Solana format failure is payto_base58_format below, not this hex rule.
    if (payToFormat === "invalid" && networkFamily(req?.network) !== "solana") {
      reasons.push({ code: "payto_invalid", effect: RULE_TO_EFFECT(policy.payToInvalid, "warn"), rule: "payToInvalid", fact: payToInvalidFact(req?.network) });
    } else if (payToFormat === "not_validated") {
      reasons.push({ code: "network_not_validated", effect: "info", fact: `the payTo format for network ${networkLabel(req?.network)} is not validated by this guard.` });
    }
    const base58 = payToBase58Assessment(req?.network, req?.payTo);
    if (base58.applies && base58.valid === false) {
      reasons.push({ code: "payto_base58_format", effect: RULE_TO_EFFECT(policy.payToBase58Format, "warn"), rule: "payToBase58Format", fact: PAYTO_BASE58_FACT });
    }
    const repeatSight = sightingOf(ctx, requestUrl, req);
    const repeatHit = repeats.check(repeatSight, Date.now());
    if (repeatHit) {
      reasons.push({ code: "repeat_payment", effect: RULE_TO_EFFECT(policy.repeatPayment, "warn"), rule: "repeatPayment", fact: repeatFact(repeatHit) });
    }
    const schema = declaredOutputSchema(pr, req);
    if (schema) currentCtx().outputSchema = schema;
    const t = req?.maxTimeoutSeconds;
    if (t === undefined || t === null) reasons.push({ code: "max_timeout_missing", effect: "info", fact: "the payment request has no maxTimeoutSeconds." });
    else if (!Number.isInteger(t) || t <= 0 || t > 600) reasons.push({ code: "max_timeout_above_600", effect: "info", fact: "the payment request's maxTimeoutSeconds is not an integer from 1 to 600." });

    let facts: GuardFacts | undefined;
    if (!host) {
      reasons.push({ code: "no_host", effect: "info", fact: "the payment request names no http(s) host to look up." });
    } else if (requestHost && (requestHost === ownHost || sameSiteHost(requestHost, ownHost))) {
      // Only the real request host can mark a payment as one to BotsRated, never the 402's own fields.
      reasons.push({ code: "botsrated_payment", effect: "info", fact: "this is a payment to BotsRated; use createPrePaymentGuard with BotsRatedClient for those." });
    } else if (!hosted) {
      reasons.push({ code: "hosted_off", effect: "info", fact: "hosted checks are off (hosted: false); only local checks ran." });
    } else {
      try {
        const pre = await lookup(host);
        facts = guardFactsFrom(pre.body, host);
        if (!pre.found) facts.covered = false;
        reasons.push(...evaluateFacts(facts, req, requestUrl ?? resourceUrl, policy));
      } catch {
        reasons.push({
          code: "botsrated_unreachable",
          effect: failOpen ? "info" : "block",
          rule: "failOpen",
          fact: "BotsRated's preflight could not be reached in time.",
        });
      }
    }
    let remoteEffect: RemotePolicyEffect | undefined;
    if (remote && host) {
      remoteEffect = await requestPolicyCheck({
        fetch: opts.fetch ?? ((input, init) => fetch(input, init)),
        baseUrl: remote.baseUrl,
        token: remote.token,
        host,
        quote: policyQuote(req),
        timeoutMs,
        failMode: remote.failMode,
      });
      if (remoteEffect.policy_version) cachedPolicyVersion = remoteEffect.policy_version;
      else if (cachedPolicyVersion) remoteEffect = { ...remoteEffect, policy_version: cachedPolicyVersion };
      if (remoteEffect.quoteAboveListingFact && !reasons.some((r) => r.code === "quote_above_listing")) {
        reasons.push({
          code: "quote_above_listing",
          effect: RULE_TO_EFFECT(policy.quoteAboveListing, "warn"),
          rule: "quoteAboveListing",
          fact: remoteEffect.quoteAboveListingFact,
        });
      }
      if (remoteEffect.effect && remoteEffect.code && remoteEffect.fact) {
        reasons.push({
          code: remoteEffect.code,
          effect: remoteEffect.effect,
          rule: remoteEffect.decision ? "remotePolicy" : "failMode",
          fact: remoteEffect.fact,
        });
      }
    }
    const publicFacts = facts ? (({ _probed, ...rest }: any) => rest)(facts) : undefined;
    // A blocked decision did not create a payment, so it is not a later repeat.
    if (!reasons.some((r) => r.effect === "block") || dryRun) repeats.record(repeatSight, Date.now());
    return finish({
      phase: "before_payment",
      host,
      reasons,
      ...(publicFacts ? { facts: publicFacts } : {}),
      ...(remoteEffect
        ? {
            ...(remoteEffect.decided_by ? { decided_by: remoteEffect.decided_by } : {}),
            ...(typeof remoteEffect.not_a_botsrated_rating === "boolean" ? { not_a_botsrated_rating: remoteEffect.not_a_botsrated_rating } : {}),
            ...(remoteEffect.policy_version ? { policy_version: remoteEffect.policy_version } : {}),
            remote_decision: remoteEffect.decision,
          }
        : {}),
    });
  }

  function recordFrom(ctx: any): (PaymentRecord & { expiresAt: number }) | undefined {
    const payload = ctx?.paymentPayload;
    const auth = payload?.payload?.authorization;
    const accepted = payload?.accepted ?? ctx?.requirements ?? ctx?.selectedRequirements;
    if (!auth || !accepted) return undefined;
    const validBefore = Number(auth.validBefore);
    const validAfter = Number(auth.validAfter);
    if (!isAddress(auth.from) || !isAddress(accepted.payTo) || !isBytes32(auth.nonce) || !isAtomicAmount(String(accepted.amount)) || !Number.isSafeInteger(validBefore)) return undefined;
    const host = tryHostOf(currentCtx().requestUrl) ?? hostAndPath(ctx?.paymentRequired?.resource?.url ?? payload?.resource?.url)?.host;
    return {
      network: cleanText(accepted.network, 40),
      asset: isAddress(accepted.asset) ? accepted.asset : "",
      from: auth.from.toLowerCase(),
      payTo: accepted.payTo.toLowerCase(),
      amount: String(accepted.amount),
      nonce: auth.nonce.toLowerCase(),
      validBefore,
      ...(Number.isSafeInteger(validAfter) ? { validAfter } : {}),
      ...(host ? { host } : {}),
      createdAt: Math.floor(Date.now() / 1000),
      expiresAt: validBefore + 3600,
    };
  }

  const prune = () => {
    const now = Math.floor(Date.now() / 1000);
    for (const [k, r] of records) if (r.expiresAt < now) records.delete(k);
    for (const [k, r] of retryKeys) if (r.expiresAt < now) retryKeys.delete(k);
  };

  function retryIdFor(payTo: unknown, requestUrl: string | undefined): string | undefined {
    const op = currentCtx().operationKey;
    const route = hostAndPath(requestUrl);
    if (op === undefined || !isAddress(payTo) || !route) return undefined;
    return retryKeys.get(JSON.stringify([op, payTo.toLowerCase(), route.host, route.path]))?.id;
  }

  function sightingOf(ctx: any, requestUrl: string | undefined, req: any): ReturnType<typeof repeatSighting> {
    const payload = ctx?.paymentPayload;
    const accepted = payload?.accepted ?? req;
    return repeatSighting({
      paymentId: paymentIdentifierOf(ctx?.paymentRequired, req, payload) ?? retryIdFor(accepted?.payTo ?? req?.payTo, requestUrl),
      url: requestUrl ?? (typeof ctx?.paymentRequired?.resource?.url === "string" ? ctx.paymentRequired.resource.url : undefined),
      amount: accepted?.amount ?? req?.amount,
      nonce: nonceOf(payload, req),
    });
  }

  /** `check` warns on a prior sighting and then records. `record` only remembers, so the payload just built is not a repeat of itself. */
  function noteRepeat(ctx: any, requestUrl: string | undefined, req: any, mode: "check" | "record") {
    const now = Date.now();
    const sighting = sightingOf(ctx, requestUrl, req);
    const hit = mode === "check" ? repeats.check(sighting, now) : undefined;
    if (mode !== "check") repeats.record(sighting, now);
    return hit;
  }

  function afterBody(ctx: any): void {
    prune();
    const rec = recordFrom(ctx);
    if (rec) records.set(`${rec.payTo}:${rec.nonce}`, rec);
    noteRepeat(ctx, currentCtx().requestUrl, ctx?.paymentPayload?.accepted ?? ctx?.selectedRequirements, "record");
    currentCtx().paid = true;
  }

  async function noteDelivery(res: Response, store: Ctx): Promise<void> {
    const read = await readDeliveryBody(res);
    if (read.skipped) return;
    const check = evaluateDelivery({
      status: res.status,
      body: read.body,
      contentType: res.headers.get("content-type"),
      schema: store.outputSchema,
      truncated: read.truncated,
    });
    if (check.effect !== "warn") return;
    emit(
      finish({
        phase: "payment_response",
        ...(store.requestUrl && tryHostOf(store.requestUrl) ? { host: tryHostOf(store.requestUrl) } : {}),
        reasons: [{ code: "delivery_check", effect: "warn", fact: deliveryFact(check) }],
      }),
    );
  }

  function responseBody(ctx: any): void {
    const auth = ctx?.paymentPayload?.payload?.authorization;
    const payTo = (ctx?.paymentPayload?.accepted ?? ctx?.requirements)?.payTo;
    if (!auth || !isBytes32(auth.nonce) || !isAddress(payTo)) return;
    const key = `${payTo.toLowerCase()}:${auth.nonce.toLowerCase()}`;
    const rec = records.get(key) ?? recordFrom(ctx);
    if (!rec) return;
    const tx = ctx?.settleResponse?.transaction;
    if (isTxHash(tx)) rec.txHashHint = tx.toLowerCase();
    records.set(key, rec);
    if (ctx?.settleResponse?.success === true) return;
    const waitUntil = rec.validBefore + 60;
    emit(
      finish({
        phase: "payment_response",
        ...(rec.host ? { host: rec.host } : {}),
        reasons: [
          {
            code: "payment_state_unknown",
            effect: "warn",
            fact: `the seller's response did not report a settled payment. The signed authorization stays valid until ${new Date(rec.validBefore * 1000).toISOString()}. Do not sign a new payment for this purchase before ${new Date(waitUntil * 1000).toISOString()}; call guard.paymentState() for an on-chain answer.`,
          },
        ],
      }),
    );
  }

  const extension = {
    key: "payment-identifier" as const,
    async enrichPaymentPayload(payload: any, paymentRequired: any): Promise<any> {
      try {
        if (!retryKeyOn || !payload || typeof payload !== "object" || payload.x402Version !== 2) return payload;
        const decl = paymentRequired?.extensions?.["payment-identifier"];
        if (!decl || typeof decl !== "object" || Array.isArray(decl)) return payload; // seller did not advertise it
        const existing = payload.extensions?.["payment-identifier"];
        if (existing?.info?.id !== undefined) return payload; // someone already set one
        const payTo = payload.accepted?.payTo;
        const route = hostAndPath(currentCtx().requestUrl) ?? hostAndPath(paymentRequired?.resource?.url);
        if (!isAddress(payTo) || !route) return payload;
        prune();
        const op = currentCtx().operationKey;
        let id: string;
        const validBefore = Number(payload.payload?.authorization?.validBefore);
        const expiresAt = (Number.isSafeInteger(validBefore) ? validBefore : Math.floor(Date.now() / 1000) + 600) + 600;
        if (op !== undefined) {
          // One id per (operation, payTo, host, path): a retry of the same operation reuses it; nothing crosses sellers.
          const k = JSON.stringify([op, payTo.toLowerCase(), route.host, route.path]);
          const hit = retryKeys.get(k);
          id = hit?.id ?? randomId();
          retryKeys.set(k, { id, expiresAt: Math.max(expiresAt, hit?.expiresAt ?? 0) });
        } else {
          id = randomId();
        }
        const base = existing && typeof existing === "object" ? existing : decl;
        const info = base.info && typeof base.info === "object" && !Array.isArray(base.info) ? base.info : {};
        const out = {
          ...payload,
          extensions: { ...(payload.extensions ?? {}), "payment-identifier": { ...base, info: { ...info, id } } },
        };
        // Invariant: the result equals the input except extensions["payment-identifier"](.info.id). Otherwise unchanged.
        const hadKey = !!existing && typeof existing === "object";
        const check = JSON.parse(JSON.stringify(out));
        if (hadKey) delete check.extensions["payment-identifier"].info.id;
        else {
          delete check.extensions["payment-identifier"];
          if (payload.extensions === undefined || payload.extensions === null) check.extensions = payload.extensions;
        }
        if (JSON.stringify(check) !== JSON.stringify(payload)) return payload;
        return out;
      } catch {
        return payload;
      }
    },
  };

  const hooks = {
    beforePaymentCreation: abortOnly(beforeBody),
    afterPaymentCreation: observeOnly(afterBody),
    paymentResponse: observeOnly(responseBody),
  };

  return {
    options: Object.freeze({ ...opts }),
    hooks,
    extension,
    install<T extends X402HookTarget>(client: T): T {
      client.onBeforePaymentCreation(hooks.beforePaymentCreation);
      client.onAfterPaymentCreation(hooks.afterPaymentCreation);
      client.onPaymentResponse?.(hooks.paymentResponse);
      if (retryKeyOn) client.registerExtension?.(extension);
      return client;
    },
    wrapFetch<F extends (input: any, init?: any) => Promise<Response>>(fetchWithPayment: F): F {
      return (async (input: any, init?: any) => {
        const parent = currentCtx();
        const store: Ctx = { requestUrl: requestUrlOf(input), ...(parent.operationKey !== undefined ? { operationKey: parent.operationKey } : {}) };
        const res = await (als ? als.run(store, () => fetchWithPayment(input, init)) : fetchWithPayment(input, init));
        if (store.paid && res instanceof Response) scheduleDeliveryCheck(() => noteDelivery(res, store));
        return res;
      }) as F;
    },
    operation<R>(operationKey: string, fn: () => Promise<R>): Promise<R> {
      return runWith({ operationKey: String(operationKey) }, fn);
    },
    records(): PaymentRecord[] {
      prune();
      return [...records.values()].map(({ expiresAt, ...r }) => ({ ...r }));
    },
    remotePolicyVersion(): string | undefined {
      return cachedPolicyVersion;
    },
    async paymentState(ref): Promise<PaymentState> {
      const full = "from" in ref ? (ref as PaymentRecord) : records.get(`${String(ref.payTo).toLowerCase()}:${String(ref.nonce).toLowerCase()}`);
      if (opts.onchain === false || !full) {
        const vb = full?.validBefore ?? Math.floor(Date.now() / 1000);
        return {
          state: "unknown",
          code: "payment_state_unknown",
          reason: opts.onchain === false ? "onchain_disabled" : "no_record",
          waitUntil: vb + 60,
          rpcHosts: [],
          message: "Payment state unknown. Do not sign a new payment for this purchase until you can confirm it.",
        };
      }
      return checkPaymentState(full, opts.onchain ?? {});
    },
  };
}

/**
 * Named preset `dry-run-only`. Logs `wouldBlock` and never stops a payment, even if `options.policy` would.
 * Dry-run is forced; there is no `dryRun` argument to turn it off. The rule table stays {@link policies.warn}
 * unless you pass `policy` (for example {@link policies.carefulBuyer}, to log the stops that preset would make).
 */
export function dryRunOnly(options: Omit<PaymentGuardOptions, "dryRun" | "preset"> = {}): PaymentGuard {
  return createPaymentGuard({ ...options, preset: "dry-run-only" });
}
