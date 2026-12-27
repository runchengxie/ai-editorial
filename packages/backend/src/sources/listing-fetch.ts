// Free listing reads: one retry for transient transport/upstream failures within the original deadline.
import { setTimeout } from "node:timers/promises";
import { guardedFetch, type GuardedFetchOptions, type GuardedResponse } from "../lib/http-fetch.ts";

// Process-local only. A later worker must independently respect provider policy.
const cooldowns = new Map<string, number>();
function holdListing(input: string, res: GuardedResponse): boolean {
  const value = res.headers.get("retry-after")?.trim();
  if (res.status !== 429 && !(res.status >= 400 && value)) return false;
  const now = Date.now();
  const until = value && /^\d+$/.test(value) ? now + Number(value) * 1000 : Date.parse(value ?? "");
  const end = Number.isFinite(until) && until > now ? until : now + 60_000;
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
  const repeatable = (opts.method ?? "GET").toUpperCase() === "GET" && opts.body === undefined;
  const deadline = Date.now() + (opts.timeoutMs ?? 20_000);
  for (let attempt = 0; ; attempt++) {
    const origin = new URL(input).origin;
    if ((cooldowns.get(origin) ?? 0) > Date.now()) throw Error("Listing origin in cooldown");
    cooldowns.delete(origin);
    const canRetry = () => repeatable && attempt === 0 && deadline - Date.now() > RETRY_DELAY_MS;
    try {
      // Listing addresses come from the source configuration, so a listed private feed host may serve them.
      const res = await guardedFetch(input, { ...opts, privateFeedHost: true, timeoutMs: Math.max(1, deadline - Date.now()) });
      if (holdListing(input, res) || !canRetry() || !transientResponse(input, res)) return res;
    } catch (error) {
      if (!canRetry() || !transientTransport(error)) throw error;
    }
    await setTimeout(RETRY_DELAY_MS);
  }
}
