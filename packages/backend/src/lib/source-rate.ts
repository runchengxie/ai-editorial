import { serialQueue } from "./request-queue.ts";
import { sharedProvider } from "./source-access.ts";
import { sourceSlot } from "./source-slot.ts";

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

// Other origins keep a process-local cooldown.
const cooldowns = new Map<string, number>();
const GITHUB_API = "https://api.github.com";
const githubQueue = serialQueue(0);
const arxivQueue = serialQueue(3000);
const arxivGroup = "https://arxiv.org";
let githubRefusals = 0;

function rateGroup(origin: string) {
  const url = URL.parse(origin);
  const provider = url && sharedProvider(url);
  return provider === "github" ? GITHUB_API : provider === "arxiv" ? arxivGroup : origin;
}

// GitHub may return 403 or 429, or consume the last request on a successful read.
// A reset is an absolute UTC epoch in seconds, unlike a numeric Retry-After.
function holdSource(initial: string, origin: string, status: number, headers: Headers, redirect: boolean): boolean {
  const github = rateGroup(origin) === GITHUB_API;
  const exhausted = github && headers.get("x-ratelimit-remaining")?.trim() === "0";
  const refused = github && (status === 403 || status === 429);
  if (github && status < 400) githubRefusals = 0;
  const value = status >= 400 || redirect ? headers.get("retry-after")?.trim() : undefined;
  if (!exhausted && !refused && status !== 429 && value === undefined) return false;
  const now = Date.now();
  const until = value && /^\d+$/.test(value) ? now + Number(value) * 1000 : Date.parse(value ?? "");
  const epoch = exhausted ? headers.get("x-ratelimit-reset")?.trim() : undefined;
  const reset = epoch && /^\d+$/.test(epoch) ? Number(epoch) * 1000 : 0;
  const directed = Math.max(Number.isSafeInteger(until) ? until : 0, Number.isSafeInteger(reset) ? reset : 0);
  // Keep refusals terminal. If the server gives no usable delay, hold later
  // GitHub requests for 1, 2, 4, 8, then 16 minutes until a successful response.
  const backoff = refused ? 60_000 * 2 ** githubRefusals : 60_000;
  if (refused) githubRefusals = Math.min(githubRefusals + 1, 4);
  const end = directed > now ? directed : now + backoff;
  for (const host of [rateGroup(initial), rateGroup(origin)]) {
    cooldowns.set(host, Math.max(end, cooldowns.get(host) ?? 0));
  }
  return true;
}

export function checkSourceCooldown(origin: string) {
  const group = rateGroup(origin);
  if ((cooldowns.get(group) ?? 0) > Date.now()) throw new SourceReadRefusedError(null);
  cooldowns.delete(group);
}

// Always release before redirecting, including a redirect within the same group.
async function reserveOrigin(origin: string, signal: AbortSignal) {
  const group = rateGroup(origin);
  const check = () => checkSourceCooldown(group);
  check();
  if (group !== GITHUB_API && group !== arxivGroup) return;
  const github = group === GITHUB_API;
  const release = await (github ? githubQueue : arxivQueue)(signal, check);
  try {
    const slot = await sourceSlot(github ? "github" : "arxiv", signal);
    try {
      if (slot.state.until > Date.now()) throw new SourceReadRefusedError(null);
      check();
      if (github) githubRefusals = slot.state.refusals;
    } catch (error) {
      slot.cancel();
      throw error;
    }
    return () => {
      try { slot.finish(cooldowns.get(group) ?? 0, github ? githubRefusals : 0); }
      finally { release(); }
    };
  } catch (error) {
    release();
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
