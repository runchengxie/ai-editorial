import { withinDeadline } from "./http-fetch.ts";

export class SourceReadRefusedError extends Error {
  readonly status: number | null;
  readonly challenge: boolean;
  constructor(status: number | null, challenge = false) {
    super(challenge ? "Source returned an access challenge"
      : status === null ? "Source origin in cooldown" : `Source read stopped at HTTP ${status}`);
    this.status = status;
    this.challenge = challenge;
    this.name = "SourceReadRefusedError";
  }
}

// Process-local only. A later worker must independently respect provider policy.
const cooldowns = new Map<string, number>();
const GITHUB_API = "https://api.github.com";
let githubQueue = Promise.resolve();
let githubRefusals = 0;

// GitHub may return 403 or 429, or consume the last request on a successful read.
// A reset is an absolute UTC epoch in seconds, unlike a numeric Retry-After.
function holdSource(initial: string, origin: string, status: number, headers: Headers, redirect: boolean): boolean {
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

export function checkSourceCooldown(origin: string) {
  if ((cooldowns.get(origin) ?? 0) > Date.now()) throw new SourceReadRefusedError(null);
  cooldowns.delete(origin);
}

// Serialize GitHub API hops, including redirects, under the existing HTTP deadline.
// Release before the next hop so a redirect back to GitHub cannot wait on itself.
async function reserveOrigin(origin: string, signal: AbortSignal) {
  checkSourceCooldown(origin);
  if (origin !== GITHUB_API) return;
  const previous = githubQueue;
  const slot = Promise.withResolvers<void>();
  githubQueue = previous.then(() => slot.promise);
  try {
    await withinDeadline(previous, signal);
    checkSourceCooldown(origin);
    return slot.resolve;
  } catch (error) {
    // An expired waiter must neither send later nor let a successor overtake the active read.
    slot.resolve();
    throw error;
  }
}

export function sourceRatePolicy(origin: string, purpose: "listing" | "article") {
  let refused = false;
  return {
    reserve: reserveOrigin,
    check: checkSourceCooldown,
    hold(target: string, status: number, headers: Headers, redirect: boolean) {
      const held = holdSource(origin, target, status, headers, redirect);
      const challenge = headers.get("cf-mitigated")?.split(",").some(v => v.trim().toLowerCase() === "challenge");
      refused = held || !!challenge || [401, 402, 403, 407, 410, 451].includes(status);
      if (challenge) throw new SourceReadRefusedError(status, true);
      // Stop before a malformed or oversized denial can look like an unreadable
      // article. A successful final response may consume the last GitHub slot.
      if (purpose === "article" && (status === 503 || (refused && (redirect || status >= 400)))) {
        throw new SourceReadRefusedError(status);
      }
      return held;
    },
    get refused() { return refused; },
  };
}
