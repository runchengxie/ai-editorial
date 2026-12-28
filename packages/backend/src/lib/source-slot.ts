import { mkdirSync, readFileSync, renameSync, rmdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { config } from "../config.ts";

interface State { until: number; next: number; refusals: number }

function readState(file: string): State {
  let raw: string;
  try { raw = readFileSync(file, "utf8"); } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { until: 0, next: 0, refusals: 0 };
    throw error;
  }
  const state = JSON.parse(raw) as State;
  if (!state || ![state.until, state.next, state.refusals].every(n => Number.isSafeInteger(n) && n >= 0)
    || state.refusals > 4) throw new Error("Invalid source budget");
  return state;
}

// One local filesystem, one directory per provider. Never break an old lock on elapsed
// time alone. A suspended worker may still own a live connection. See docs/source-policy.md.
export async function sourceSlot(provider: "github" | "arxiv", signal: AbortSignal) {
  const root = join(config.dataDir, "source-budgets");
  const lock = join(root, provider + ".lock");
  const file = join(root, provider + ".json");
  mkdirSync(root, { recursive: true, mode: 0o700 });
  for (;;) {
    signal.throwIfAborted();
    try {
      mkdirSync(lock, { mode: 0o700 });
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      await wait(50, undefined, { signal });
    }
  }
  try {
    const state = readState(file);
    const remaining = state.next - Date.now();
    if (remaining > 0) {
      await wait(Math.min(remaining + 1, 3001), undefined, { signal });
      if (Date.now() < state.next) throw new Error("Source request interval not elapsed");
    }
    signal.throwIfAborted();
    return {
      state,
      cancel: () => rmdirSync(lock),
      finish(until: number, refusals: number) {
        const next = provider === "arxiv" ? Date.now() + 3001 : 0;
        const temp = join(lock, "pending");
        // Leave the lock in place if a completed read cannot be recorded.
        writeFileSync(temp, JSON.stringify({ until, next, refusals }), { flag: "wx", mode: 0o600, flush: true });
        renameSync(temp, file);
        rmdirSync(lock);
      },
    };
  } catch (error) {
    rmdirSync(lock);
    throw error;
  }
}
