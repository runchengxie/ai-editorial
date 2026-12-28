import { JINA_PREFIX } from "./jina-url.ts";

// See docs/source-policy.md. The catalog records the five feeds, but we have
// no separate permission to automate this bridge. Check destinations, not IDs.
const bridge = "wechat2rss.bestblogs.dev";
const reader = new URL(JINA_PREFIX).hostname;
const hostname = (url: URL) => url.hostname.replace(/\.$/, "");

export function sourceAccessPaused(url: URL): boolean {
  const host = hostname(url);
  if (host === bridge) return true;
  if (host !== reader) return false;
  const target = URL.parse(url.pathname.slice(1));
  return target !== null && hostname(target) === bridge;
}

export class SourceAccessPausedError extends Error {
  constructor() {
    super("Source access paused pending permission");
    this.name = "SourceAccessPausedError";
  }
}

export function assertSourceAccess(url: URL): void {
  if (sourceAccessPaused(url)) throw new SourceAccessPausedError();
}
