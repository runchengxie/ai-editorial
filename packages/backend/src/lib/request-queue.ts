import { addAbortListener } from "node:events";
import { setTimeout as wait } from "node:timers/promises";

/** Bound the wait for DNS or a queue slot. Callers send only after a successful wait. */
export async function withinDeadline<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted();
  let subscription: ReturnType<typeof addAbortListener> | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_resolve, reject) => {
      subscription = addAbortListener(signal, () => reject(signal.reason));
    })]);
  } finally {
    subscription?.[Symbol.dispose]();
  }
}

// A timed-out waiter must never send or let its successor pass an active read.
// The gap runs from release, after the previous body is consumed or cancelled.
export function serialQueue(gapMs: number) {
  let tail = Promise.resolve();
  let next = 0;
  return async (signal: AbortSignal, check: () => void) => {
    const previous = tail;
    const slot = Promise.withResolvers<void>();
    tail = previous.then(() => slot.promise);
    try {
      await withinDeadline(previous, signal);
      check();
      const remaining = Math.ceil(next - performance.now());
      if (remaining > 0) {
        await wait(remaining + 1, undefined, { signal });
        if (performance.now() < next) throw new Error("Source request interval not elapsed");
        check();
      }
      signal.throwIfAborted();
      return () => {
        if (gapMs) next = performance.now() + gapMs;
        slot.resolve();
      };
    } catch (error) {
      slot.resolve();
      throw error;
    }
  };
}
