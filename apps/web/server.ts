// Standalone renderer. All API requests go over HTTP to the configured loopback service.
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { isApiOwned, OAUTH_PROBE_PATHS, resolveRedirect } from "@aihot/contracts/http-policy";
import { clientHeaders, proxyToApi } from "./app/lib/api-proxy.server.ts";
import { logError } from "./app/lib/errors.server.ts";
import { createWebSsrHandler } from "./ssr.ts";

const oauthProbes = new Set(OAUTH_PROBE_PATHS);
const TRUST_PROXY = process.env.TRUST_PROXY === "true";

export async function createWebServer() {
  const app = Fastify({
    keepAliveTimeout: 65_000,
    routerOptions: { maxParamLength: 300 },
    genReqId(req) {
      const id = req.headers["x-request-id"];
      return typeof id === "string" && /^[A-Za-z0-9._-]{8,64}$/.test(id) ? id : randomUUID();
    },
  });
  app.addHook("onRequest", async (req, reply) => {
    const target = req.raw.url ?? "/";
    const qi = target.indexOf("?");
    const pathname = qi < 0 ? target : target.slice(0, qi);
    const search = qi < 0 ? "" : target.slice(qi);
    if (oauthProbes.has(pathname)) {
      return reply.code(404).header("Cache-Control", "public, max-age=3600").send({ error: "not_found" });
    }
    const decision = resolveRedirect(pathname, search);
    if (decision) {
      for (const [k, v] of Object.entries(decision.headers)) reply.header(k, v);
      if (pathname.endsWith(".data")) reply.header("X-Robots-Tag", "noindex");
      if (decision.location) return reply.code(decision.status).header("Location", decision.location).send();
      return reply.code(decision.status).type("text/plain; charset=utf-8").send(decision.status === 410 ? "Gone" : "Not found");
    }
    if (isApiOwned(pathname)) {
      reply.hijack();
      proxyToApi(req.raw, reply.raw, clientHeaders(req.raw, TRUST_PROXY));
      return reply;
    }
  });
  app.setNotFoundHandler(await createWebSsrHandler());
  return app;
}

if (import.meta.main) {
  process.on("unhandledRejection", reason => logError(reason, { msg: "unhandled rejection" }));
  const app = await createWebServer();
  const address = await app.listen({ port: Number(process.env.WEB_PORT || 3000), host: process.env.WEB_HOST || "127.0.0.1" });
  const port = Number(new URL(address).port);
  if (process.env.SITE_URL) {
    const site = new URL(process.env.SITE_URL);
    if (site.port === "0") { site.port = String(port); process.env.SITE_URL = site.origin; }
  }
  console.log(JSON.stringify({ level: "info", msg: "web started", port, pid: process.pid }));
  const shutdown = () => app.close().then(() => process.exit(0));
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}
