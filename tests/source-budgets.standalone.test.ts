// Use exact catalog hosts only with an in-memory dispatcher and no network.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { MockAgent, getGlobalDispatcher, setGlobalDispatcher } from "undici";
import { config } from "@aihot/backend/config";
import { guardedFetch } from "@aihot/backend/lib/http-fetch";
import { assertPublicUrl } from "@aihot/backend/lib/url";
import { fetchListing, fetchListingResource } from "@aihot/backend/sources/listing-fetch";
import { jinaRead } from "@aihot/backend/providers/jina";
import { sourceAccessPaused } from "@aihot/backend/lib/source-access";

const previous = getGlobalDispatcher();
const prior = { allowPrivateNetworkFetch: config.allowPrivateNetworkFetch, egressProxyUrl: config.egressProxyUrl };
const agent = new MockAgent();
agent.disableNetConnect();
const originalData = config.dataDir;
const scratch = mkdtempSync(join(tmpdir(), "source-policy-"));
config.dataDir = scratch;
config.allowPrivateNetworkFetch = true;
config.egressProxyUrl = null;
setGlobalDispatcher(agent);
after(async () => {
  config.dataDir = originalData;
  rmSync(scratch, { recursive: true });
  setGlobalDispatcher(previous);
  Object.assign(config, prior);
  await agent.close();
});

test("SEC reads stay paused before DNS, private exceptions and rendering", async () => {
  const paused = /Source access paused/;
  let lookups = 0;
  const resolve = async () => { lookups++; return ["93.184.216.34"]; };
  for (const host of ["sec.gov", "WWW.SEC.GOV.", "data.sec.gov", "archives.sec.gov"]) {
    const url = "https://" + host + "/public";
    assert.ok(sourceAccessPaused(new URL(url)));
    await assert.rejects(assertPublicUrl(url, false, resolve, [host]), paused);
    await assert.rejects(assertPublicUrl(url, true, resolve), paused);
    await assert.rejects(assertPublicUrl("https://r.jina.ai/" + url, true, resolve), paused);
    await assert.rejects(jinaRead(url, { purpose: "source_detail", subject: "fixture" }), paused);
  }
  assert.equal(lookups, 0);
  for (const host of ["notsec.gov", "sec.gov.example.org"]) {
    const url = "https://" + host + "/sec.gov";
    assert.equal(sourceAccessPaused(new URL(url)), false);
  }
  agent.get("https://example.org").intercept({ path: "/news" }).reply(307, "", { headers: { location: "https://www.sec.gov/notices" } });
  agent.get("https://www.sec.gov").intercept({ path: "/notices" }).reply(200, "");
  await assert.rejects(fetchListing("https://example.org/news", { privateFeedHost: true }), paused);
  assert.ok(agent.pendingInterceptors().some(i => i.path === "/notices"));
});

test("arXiv retries, RSS and redirects share one interval under the original deadline", async () => {
  const api = "https://export.arxiv.org", rss = "https://rss.arxiv.org";
  const page = "https://arxiv.org";
  const hits: number[] = [];
  const reply = () => { hits.push(performance.now()); return "fixture"; };
  agent.get(api).intercept({ path: "/api/query" }).reply(500, reply);
  agent.get(api).intercept({ path: "/api/query" }).reply(200, reply);
  agent.get(rss).intercept({ path: "/expired" }).reply(200, reply);
  agent.get(rss).intercept({ path: "/rss/cs.AI" }).reply(302, reply, { headers: { location: page + "/rss/cs.AI" } });
  agent.get(page).intercept({ path: "/rss/cs.AI" }).reply(200, reply);
  const listing = await fetchListing(api + "/api/query");
  assert.equal(listing.status, 200);
  assert.ok(hits[1]! - hits[0]! >= 3000);
  await assert.rejects(guardedFetch(rss + "/expired", { timeoutMs: 50 }), /abort|timed out|timeout/i);
  assert.equal((await fetchListingResource(rss + "/rss/cs.AI", {})).status, 200);
  assert.equal(hits.length, 4);
  for (let i = 1; i < hits.length; i++) assert.ok(hits[i]! - hits[i - 1]! >= 3000);
  assert.ok(agent.pendingInterceptors().some(i => i.path === "/expired"));
  await assert.rejects(jinaRead(page + "/abs/0000.00000", { purpose: "body_fallback", subject: "fixture" }), /Source access paused/);
});

test("an arXiv rejection pauses sibling hosts but leaves unrelated hosts alone", async () => {
  const api = "https://export.arxiv.org", rss = "https://rss.arxiv.org";
  agent.get(api).intercept({ path: "/api/limit" }).reply(429, "later", { headers: { "retry-after": "60" } });
  agent.get(rss).intercept({ path: "/pending" }).reply(200, "unread");
  agent.get("https://arxiv.org.example.org").intercept({ path: "/" }).reply(200, "ok");
  const first = fetchListing(api + "/api/limit");
  const next = assert.rejects(fetchListing(rss + "/pending"), /cooldown/);
  assert.equal((await first).status, 429);
  await next;
  assert.equal((await fetchListing("https://arxiv.org.example.org/")).text(), "ok");
  assert.ok(agent.pendingInterceptors().some(i => i.path === "/pending"));
});
