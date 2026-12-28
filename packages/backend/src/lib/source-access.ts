import { JINA_PREFIX } from "./jina-url.ts";

// See docs/source-policy.md. Check destinations, including redirects and
// supported renderer addresses, without changing the catalog or offline links.
const bridge = "wechat2rss.bestblogs.dev";
const reader = new URL(JINA_PREFIX).hostname;
const hostname = (url: URL) => url.hostname.replace(/\.$/, "");

export function sharedProvider(url: URL) {
  const host = hostname(url);
  if (host === "api.github.com") return "github";
  if (host === "arxiv.org" || host.endsWith(".arxiv.org")) return "arxiv";
  return null;
}

export function sourceAccessPaused(url: URL, rendered = false): boolean {
  const host = hostname(url);
  if (host === bridge || host === "sec.gov" || host.endsWith(".sec.gov")) return true;
  // An external renderer cannot participate in local request queues.
  if (sharedProvider(url)) return rendered;
  if (host !== reader) return false;
  const target = URL.parse(url.pathname.slice(1));
  return !target || hostname(target) === reader || sourceAccessPaused(target, true);
}

export class SourceAccessPausedError extends Error {
  constructor() {
    super("Source access paused pending review");
    this.name = "SourceAccessPausedError";
  }
}

export function assertSourceAccess(url: URL, rendered = false): void {
  if (sourceAccessPaused(url, rendered)) throw new SourceAccessPausedError();
}
