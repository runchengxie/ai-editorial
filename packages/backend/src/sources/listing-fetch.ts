// Free listing reads: one retry for transient transport/upstream failures within the original deadline,
// plus shared HTTP conditional validation (ETag / Last-Modified -> 304 Not Modified).
import { setTimeout } from "node:timers/promises";
import { guardedFetch, withinDeadline, type GuardedFetchOptions, type GuardedResponse } from "../lib/http-fetch.ts";

import { sha256, stableJson } from "../lib/ids.ts";
import type { Candidate, SourceRow } from "./types.ts";

// Process-local only. A later worker must independently respect provider policy.
const cooldowns = new Map<string, number>();
const GITHUB_API = "https://api.github.com";
let githubQueue = Promise.resolve();
let githubRefusals = 0;

// GitHub may return 403 or 429, or consume the last request on a successful read.
// A reset is an absolute UTC epoch in seconds, unlike a numeric Retry-After.
function holdListing(initial: string, origin: string, status: number, headers: Headers, redirect: boolean): boolean {
  const github = origin === GITHUB_API;
  const exhausted = github && headers.get("x-ratelimit-remaining")?.trim() === "0";
  const refused = github && (status === 403 || status === 429);
  if (github && status < 400) githubRefusals = 0;
  const value = status >= 400 || redirect ? headers.get("retry-after")?.trim() : undefined;
  if (!exhausted && !refused && status !== 429 && value === undefined) return false;
  const now = Date.now();
  const until = value && /^\d+$/.test(value) ? now + Number(value) * 1000 : Date.parse(value ?? "");
  const epoch = exhausted ? headers.get("x-ratelimit-reset")?.trim() : undefined;
  const reset = epoch && /^\d+$/.test(epoch) ? Number(epoch) * 1000 : 0;
  const directed = Math.max(Number.isFinite(until) ? until : 0, Number.isSafeInteger(reset) ? reset : 0);
  // Keep refusals terminal. If the server gives no usable delay, hold later
  // GitHub requests for 1, 2, 4, 8, then 16 minutes until a successful response.
  const backoff = refused ? 60_000 * 2 ** githubRefusals : 60_000;
  if (refused) githubRefusals = Math.min(githubRefusals + 1, 4);
  const end = directed > now ? directed : now + backoff;
  for (const host of [initial, origin]) {
    cooldowns.set(host, Math.max(end, cooldowns.get(host) ?? 0));
  }
  return true;
}

const TRANSIENT_CODES = new Set(["ECONNRESET", "EPIPE", "ETIMEDOUT", "EAI_AGAIN", "UND_ERR_SOCKET", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT"]);

function transientTransport(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error.name === "TimeoutError" || TRANSIENT_CODES.has((error as NodeJS.ErrnoException).code ?? "")) return true;
  if (error instanceof AggregateError) return error.errors.length > 0 && error.errors.every(transientTransport);
  return transientTransport(error.cause);
}

function youtubeFeed(input: string): boolean {
  const url = new URL(input);
  return url.protocol === "https:" && ["youtube.com", "www.youtube.com"].includes(url.hostname)
    && url.pathname === "/feeds/videos.xml" && /^UC[\w-]{22}$/.test(url.searchParams.get("channel_id") ?? "");
}

function transientResponse(input: string, res: GuardedResponse): boolean {
  // A working YouTube channel feed can intermittently return 404. Other missing URLs stay errors.
  return [500, 502, 503, 504].includes(res.status) || res.status === 404 && youtubeFeed(input) && youtubeFeed(res.url);
}

function checkOrigin(origin: string) {
  if ((cooldowns.get(origin) ?? 0) > Date.now()) throw Error("Listing origin in cooldown");
  cooldowns.delete(origin);
}

// Serialize GitHub API hops, including redirects, under the existing HTTP deadline.
// Release before the next hop so a redirect back to GitHub cannot wait on itself.
async function reserveOrigin(origin: string, signal: AbortSignal) {
  checkOrigin(origin);
  if (origin !== GITHUB_API) return;
  const previous = githubQueue;
  const slot = Promise.withResolvers<void>();
  githubQueue = previous.then(() => slot.promise);
  try {
    await withinDeadline(previous, signal);
    checkOrigin(origin);
    return slot.resolve;
  } catch (error) {
    // An expired waiter must neither send later nor let a successor overtake the active read.
    slot.resolve();
    throw error;
  }
}

function listingPolicy(origin: string) {
  let refused = false;
  return {
    reserve: reserveOrigin,
    check: checkOrigin,
    hold(target: string, status: number, headers: Headers, redirect: boolean) {
      const held = holdListing(origin, target, status, headers, redirect);
      refused = held || status === 401 || status === 403;
      return held;
    },
    get refused() { return refused; },
  };
}

// Discovered script and metadata URLs get the same pauses, without retries or private feed access.
export function fetchListingResource(input: string, opts: Pick<GuardedFetchOptions, "headers" | "timeoutMs" | "truncate">) {
  return guardedFetch(input, { ...opts, privateFeedHost: false, ratePolicy: listingPolicy(new URL(input).origin) });
}

export async function fetchListing(input: string, opts: GuardedFetchOptions = {}): Promise<GuardedResponse> {
  const deadline = Date.now() + (opts.timeoutMs ?? 20_000);
  const repeatable = (opts.method ?? "GET").toUpperCase() === "GET" && opts.body === undefined;
  const origin = new URL(input).origin;
  const delay = 750 + Math.floor(Math.random() * 750);
  for (let attempt = 0; ; attempt++) {
    checkOrigin(origin);
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new DOMException("Listing deadline expired", "TimeoutError");
    const ratePolicy = listingPolicy(origin);
    const canRetry = () => !ratePolicy.refused && repeatable && attempt === 0 && deadline - Date.now() > delay;
    try {
      // Listing addresses come from the source configuration, so a listed private feed host may serve them.
      const res = await guardedFetch(input, { ...opts, privateFeedHost: true, timeoutMs: remaining, ratePolicy });
      if (!canRetry() || !transientResponse(input, res)) return res;
    } catch (error) {
      if (!canRetry() || !transientTransport(error)) throw error;
    }
    await setTimeout(delay);
  }
}

export interface ListingValidator {
  configHash: string;
  responseUrl: string;
  etag: string | null;
  lastModified: string | null;
}

export interface ListingRead {
  candidates: Candidate[];
  validator: ListingValidator | null;
  notModified: boolean;
}

export async function fetchConditionalListing(
  url: string,
  source: SourceRow,
  plainHeaders: Record<string, string>,
  opts: GuardedFetchOptions & { force?: boolean; cursorKey?: "rss" | "listing" } = {},
): Promise<{ res: GuardedResponse; validator: ListingValidator; notModified: boolean }> {
  const { force = false, cursorKey = source.kind === "rss" ? "rss" : "listing", ...fetchOpts } = opts;
  // Config changes can alter parsing or filtering even when the upstream bytes did not change.
  const configHash = sha256(stableJson(source.config));
  const stored = (source.cursor?.[cursorKey] ?? source.cursor?.rss ?? source.cursor?.listing) as ListingValidator | undefined;
  const previous = !force && stored?.configHash === configHash ? stored : null;
  const headers: Record<string, string> = { ...plainHeaders };
  if (previous?.etag) headers["if-none-match"] = previous.etag;
  if (previous?.lastModified) headers["if-modified-since"] = previous.lastModified;
  let res = await fetchListing(url, { ...fetchOpts, headers });
  // A redirect may have changed destinations, whose ETag namespace is unrelated to the old one.
  if (res.status === 304 && previous && res.url !== previous.responseUrl) {
    res = await fetchListing(url, { ...fetchOpts, headers: plainHeaders });
  }
  const validator: ListingValidator = {
    configHash,
    responseUrl: res.url,
    etag: res.headers.get("etag") ?? (res.status === 304 ? previous?.etag ?? null : null),
    lastModified: res.headers.get("last-modified") ?? (res.status === 304 ? previous?.lastModified ?? null : null),
  };
  const notModified = Boolean(res.status === 304 && previous && (previous.etag || previous.lastModified) && res.url === previous.responseUrl);
  return { res, validator, notModified };
}
