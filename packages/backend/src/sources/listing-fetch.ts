// Free listing reads: one retry for transient transport/upstream failures within the original deadline.
import { setTimeout } from "node:timers/promises";
import { guardedFetch, withinDeadline, type GuardedFetchOptions, type GuardedResponse } from "../lib/http-fetch.ts";

// Process-local only. A later worker must independently respect provider policy.
const cooldowns = new Map<string, number>();
const GITHUB_API = "https://api.github.com";
let githubQueue = Promise.resolve();
let githubRefusals = 0;

// GitHub may return 403 or 429, or consume the last request on a successful read.
// A reset is an absolute UTC epoch in seconds, unlike a numeric Retry-After.
function holdListing(input: string, res: GuardedResponse): boolean {
  const github = new URL(res.url).origin === GITHUB_API;
  const exhausted = github && res.headers.get("x-ratelimit-remaining")?.trim() === "0";
  const refused = github && (res.status === 403 || res.status === 429);
  if (github && res.status < 400) githubRefusals = 0;
  const value = res.status >= 400 ? res.headers.get("retry-after")?.trim() : undefined;
  if (!exhausted && !refused && res.status !== 429 && !value) return false;
  const now = Date.now();
  const until = value && /^\d+$/.test(value) ? now + Number(value) * 1000 : Date.parse(value ?? "");
  const epoch = exhausted ? res.headers.get("x-ratelimit-reset")?.trim() : undefined;
  const reset = epoch && /^\d+$/.test(epoch) ? Number(epoch) * 1000 : 0;
  const directed = Math.max(Number.isFinite(until) ? until : 0, Number.isSafeInteger(reset) ? reset : 0);
  // Keep refusals terminal. If the server gives no usable delay, hold later
  // GitHub requests for 1, 2, 4, 8, then 16 minutes until a successful response.
  const backoff = refused ? 60_000 * 2 ** githubRefusals : 60_000;
  if (refused) githubRefusals = Math.min(githubRefusals + 1, 4);
  const end = directed > now ? directed : now + backoff;
  for (const url of [input, res.url]) {
    const origin = new URL(url).origin;
    cooldowns.set(origin, Math.max(end, cooldowns.get(origin) ?? 0));
  }
  return true;
}

const RETRY_DELAY_MS = 1000;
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

export async function fetchListing(input: string, opts: GuardedFetchOptions = {}): Promise<GuardedResponse> {
  const timeout = opts.timeoutMs ?? 20_000;
  const deadline = Date.now() + timeout;
  if (new URL(input).origin !== GITHUB_API) return requestListing(input, opts, deadline);

  // All configured release feeds share one API origin. A timed-out waiter
  // must neither send later nor let its successor overtake an in-flight read.
  const previous = githubQueue;
  const slot = Promise.withResolvers<void>();
  githubQueue = previous.then(() => slot.promise);
  try {
    await withinDeadline(previous, AbortSignal.timeout(timeout));
    return await requestListing(input, opts, deadline);
  } finally {
    slot.resolve();
  }
}

async function requestListing(input: string, opts: GuardedFetchOptions, deadline: number): Promise<GuardedResponse> {
  const repeatable = (opts.method ?? "GET").toUpperCase() === "GET" && opts.body === undefined;
  const origin = new URL(input).origin;
  for (let attempt = 0; ; attempt++) {
    if ((cooldowns.get(origin) ?? 0) > Date.now()) throw Error("Listing origin in cooldown");
    cooldowns.delete(origin);
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new DOMException("Listing deadline expired", "TimeoutError");
    const canRetry = () => repeatable && attempt === 0 && deadline - Date.now() > RETRY_DELAY_MS;
    try {
      // Listing addresses come from the source configuration, so a listed private feed host may serve them.
      const res = await guardedFetch(input, { ...opts, privateFeedHost: true, timeoutMs: remaining });
      if (holdListing(input, res) || !canRetry() || !transientResponse(input, res)) return res;
    } catch (error) {
      if (!canRetry() || !transientTransport(error)) throw error;
    }
    await setTimeout(RETRY_DELAY_MS);
  }
}
