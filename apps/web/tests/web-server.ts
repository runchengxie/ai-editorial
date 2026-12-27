// Browser tests spawn the production web process with an isolated HTTP API.
// Cache tests can also mount the renderer behind an in-memory Fastify cache.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import Fastify, { type FastifyInstance } from "fastify";
import type { Page } from "@playwright/test";
import type { DataRouter } from "react-router";
import { isApiOwned, OAUTH_PROBE_PATHS, resolveRedirect } from "@aihot/contracts/http-policy";
import type { FeedItemSummary, SiteItemDetail } from "@aihot/contracts/site";
import { serverModules } from "@aihot/backend/modules";
import { attachOriginCache, isInternalPrefresh, type OriginCacheHandle, type OriginCacheOptions } from "../../api/src/http/origin-cache.ts";
import { createWebSsrHandler } from "../ssr.ts";

/** When the synthetic reports were published. */
export const FIXTURE_AT = "2026-10-04T08:00:00.000Z";

/** A report as list cards show it; the fields a test does not name are fixed. */
export function feedItem(fields: Partial<FeedItemSummary> & Pick<FeedItemSummary, "id" | "title">): FeedItemSummary {
  return {
    summary: "固定摘要", reason: "固定推荐理由", source: { name: "Fixture" }, publishedAt: FIXTURE_AT, timelineAt: FIXTURE_AT,
    category: "ai-models", tags: [], score: 80, selected: true, channel: "news", x: null, ...fields,
  };
}

/** A report as its article page shows it; the fields a test does not name are fixed. */
export function itemDetail(fields: Partial<SiteItemDetail> & Pick<SiteItemDetail, "id" | "title">): SiteItemDetail {
  return {
    publishedDay: null,
    ...feedItem({ id: fields.id, title: fields.title }), x: null, originalTitle: null, links: { original: "https://example.org/article" },
    discoveredAt: FIXTURE_AT, story: null, readingMode: "full", author: null,
    body: { zh: "<p>固定正文</p>", original: null, zhKind: "translation", complete: true },
    outline: [], relatedStories: [], topics: [], tagTopics: {}, daily: null, indexable: true, googleNoindex: false, markdownAvailable: true, group: null, hasTranslation: true, bodyLanguage: "zh", mentions: [],
    ...fields,
  };
}

/**
 * A synthetic api. `route` answers first: a value it returns is sent as JSON (with any status it set), and
 * a response it ends itself is left alone. What it leaves unanswered gets the reads every page makes (site
 * metadata, the analytics beacon, health), and anything else a 404.
 */
export function fakeApi(route: (url: URL, res: ServerResponse, req: IncomingMessage) => unknown = () => undefined): Server {
  return createServer(async (req, res) => {
    const url = new URL(req.url!, `http://${req.headers.host}`);
    res.setHeader("Content-Type", "application/json");
    const body = await route(url, res, req);
    if (res.writableEnded) return;
    if (body !== undefined) return res.end(JSON.stringify(body));
    if (url.pathname === "/api/site/meta") return res.end(JSON.stringify({ changelogVersion: "fixture" }));
    if (url.pathname === "/api/site/track") { res.statusCode = 204; return res.end(); }
    if (url.pathname === "/api/health") return res.end("{}");
    res.statusCode = 404;
    res.end(JSON.stringify({ code: "not_found" }));
  });
}

const oauthProbes = new Set(OAUTH_PROBE_PATHS);

/** Builds an in-process Fastify server mounting redirects, optional originCache, and real Web SSR. */
export async function createMergedTestApp(options: {
  originCache?: boolean | OriginCacheOptions;
} = {}): Promise<{ app: FastifyInstance; originCache: OriginCacheHandle | null }> {
  const skipAnalytics = new WeakSet<IncomingMessage>();
  const app = Fastify({
    logger: false,
    genReqId: (req) => {
      const incoming = req.headers["x-request-id"];
      return typeof incoming === "string" && /^[A-Za-z0-9._-]{8,64}$/.test(incoming) ? incoming : randomUUID();
    },
    routerOptions: { ignoreTrailingSlash: false, maxParamLength: 300 },
  });

  app.addHook("onResponse", async (req, reply) => {
    const pathname = (req.raw.url ?? "").split("?")[0] ?? "/";
    if (skipAnalytics.has(req.raw) || isInternalPrefresh(req)) return;
    for (const m of serverModules()) {
      m.on?.requestAnswered?.(req, reply, pathname);
    }
  });

  app.addHook("onRequest", async (req, reply) => {
    const raw = req.raw.url ?? "/";
    const qi = raw.indexOf("?");
    const pathname = qi >= 0 ? raw.slice(0, qi) : raw;
    const search = qi >= 0 ? raw.slice(qi) : "";
    if (oauthProbes.has(pathname)) {
      return reply.code(404).header("Cache-Control", "public, max-age=3600").type("application/json").send('{"error":"not_found"}');
    }
    const decision = resolveRedirect(pathname, search);
    if (decision) {
      if (!isApiOwned(pathname)) skipAnalytics.add(req.raw);
      for (const [k, v] of Object.entries(decision.headers)) reply.header(k, v);
      if (pathname.endsWith(".data")) reply.header("X-Robots-Tag", "noindex");
      if (decision.location) return reply.code(decision.status).header("Location", decision.location).send();
      return reply.code(decision.status).type("text/plain; charset=utf-8").send(decision.status === 410 ? "Gone" : "Not found");
    }
  });

  const originCache = options.originCache
    ? attachOriginCache(app, options.originCache === true ? { listenDb: false } : { listenDb: false, ...options.originCache })
    : null;

  const webHandler = await createWebSsrHandler({ onSkipAnalytics: raw => skipAnalytics.add(raw) });

  app.setNotFoundHandler((req, reply) => webHandler(req, reply));
  return { app, originCache };
}

export interface WebServer {
  origin: string;
  port: number;
  /** What the server wrote to stderr so far: its error lines. */
  logs: () => string;
  /** Stops the web server and the api. */
  stop: () => Promise<void>;
}

/** Starts `api` and a merged Fastify+SSR child process that reads it. */
export async function startWebServer(api: Server, env: NodeJS.ProcessEnv = {}): Promise<WebServer> {
  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  let logs = "";
  const web = spawn(process.execPath, [fileURLToPath(new URL("../server.ts", import.meta.url))], {
    env: {
      ...process.env,
      WEB_HOST: "127.0.0.1",
      WEB_PORT: "0",
      TRUST_PROXY: "false",
      SITE_URL: "http://127.0.0.1:0",
      API_BASE_URL: `http://127.0.0.1:${(api.address() as AddressInfo).port}`,
      ...env,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stopping: Promise<void> | undefined;
  const stop = () => stopping ??= shutdown();
  async function shutdown() {
    if (web.exitCode === null && web.signalCode === null) {
      const exited = once(web, "exit");
      web.kill("SIGTERM");
      await exited;
    }
    api.closeAllConnections();
    await new Promise<void>((resolve) => api.close(() => resolve()));
  }
  let port: number;
  try {
    port = await new Promise<number>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error(`web did not start: ${logs}`)), 15_000);
      web.once("exit", () => { clearTimeout(timeout); reject(new Error(`web exited: ${logs}`)); });
      web.stderr!.on("data", (chunk) => { logs += String(chunk); });
      const output = createInterface({ input: web.stdout! });
      output.on("line", line => {
        const record = JSON.parse(line);
        if (record.msg === "web started") { clearTimeout(timeout); output.close(); web.stdout!.resume(); resolve(record.port); }
      });
    });
  } catch (error) {
    await stop();
    throw error;
  }
  return { origin: `http://127.0.0.1:${port}`, port, logs: () => logs, stop };
}

/**
 * Opens `url` for a test that acts on the page; reading the server's HTML needs only `goto`.
 */
export async function visit(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.waitForFunction(() => (globalThis as { __reactRouterDataRouter?: DataRouter }).__reactRouterDataRouter?.state.initialized);
}
