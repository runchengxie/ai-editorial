// Free listing reads: one retry after a dropped connection or an upstream 500, YouTube's intermittent
// missing feed included, and nothing else is read twice. Without live services or a database.
import assert from "node:assert/strict";
import { syncBuiltinESMExports } from "node:module";
import { after, mock, test } from "node:test";
import timersPromises from "node:timers/promises";
import { MockAgent, getGlobalDispatcher, setGlobalDispatcher } from "undici";
import { config } from "@aihot/backend/config";
import { fetchWebPage } from "@aihot/backend/content/web-page";
import { setOriginConcurrencyLimit } from "@aihot/backend/lib/http-fetch";
import { fetchListing } from "@aihot/backend/sources/listing-fetch";
import { fetchRss } from "@aihot/backend/sources/rss";
import { fetchDetail, fetchWebList } from "@aihot/backend/sources/web-list";
import { fetchJsonList } from "@aihot/backend/sources/json-list";
import type { SourceRow } from "@aihot/backend/sources/types";

const previousDispatcher = getGlobalDispatcher();
const previousPrivate = config.allowPrivateNetworkFetch;
const previousProxy = config.egressProxyUrl;
const mockAgent = new MockAgent();
mockAgent.disableNetConnect();
setGlobalDispatcher(mockAgent);
config.allowPrivateNetworkFetch = true;
config.egressProxyUrl = null;
// The pause before the retry is not what is under test.
mock.method(timersPromises, "setTimeout", async () => undefined);
syncBuiltinESMExports();
after(async () => {
  mock.restoreAll();
  syncBuiltinESMExports();
  config.allowPrivateNetworkFetch = previousPrivate;
  config.egressProxyUrl = previousProxy;
  setGlobalDispatcher(previousDispatcher);
  await mockAgent.close();
});

const origin = "https://publisher.invalid";

test("forced RSS, redirected listings and detail requests cannot contact the paused bridge", async () => {
  const bridge = "https://wechat2rss.bestblogs.dev";
  const paused = /Source access paused/;
  mockAgent.get(bridge).intercept({ path: "/paused" }).reply(200, "never fetched");
  mockAgent.get(origin).intercept({ path: "/to-bridge" }).reply(302, "", { headers: { location: bridge + "/paused" } });
  await assert.rejects(fetchRss(source("rss", { feedUrl: bridge + "/paused" }), { force: true }), paused);
  await assert.rejects(fetchListing(origin + "/to-bridge"), paused);
  await assert.rejects(fetchDetail(bridge + "/paused", source("rss", {}), { date: true, title: false, summary: false }), paused);
  assert.ok(mockAgent.pendingInterceptors().some(i => i.path === "/paused"));
});
const channelPath = "/feeds/videos.xml?channel_id=UCV03SRZXJEz-hchIAogeJOg";
const youtube = "https://www.youtube.com";
const xml = '<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>A new video</title><link href="https://www.youtube.com/watch?v=video"/><published>2026-10-02T19:44:06Z</published></entry></feed>';
const source = (kind: string, config: Record<string, unknown>, cursor: SourceRow["cursor"] = null) =>
  ({ id: "listing-retry", kind, config, cursor, participation_mode: "editorial" }) as SourceRow;
const dropped = (message = "Client network socket disconnected before secure TLS connection was established") =>
  Object.assign(new Error(message), { code: "ECONNRESET" });

test("an explicit challenge response cannot supply a feed or redirect to another read", async () => {
  const headers = { "cf-mitigated": "challenge", "content-type": "text/html" };
  const site = mockAgent.get(origin);
  site.intercept({ path: "/challenge" }).reply(200, xml, { headers });
  site.intercept({ path: "/challenge-hop" }).reply(302, "", { headers: { ...headers, location: "/not-contacted" } });
  site.intercept({ path: "/not-contacted" }).reply(200, xml);
  await assert.rejects(fetchListing(origin + "/challenge"), /challenge/i);
  await assert.rejects(fetchListing(origin + "/challenge-hop"), /challenge/i);
  assert.ok(mockAgent.pendingInterceptors().some(i => i.path === "/not-contacted"));
});

test("a blocked web page never follows an alternate and denied copies keep their refusal status", async () => {
  const site = mockAgent.get(origin);
  const headers = { "content-type": "text/html" };
  const link = '<link rel="alternate" type="text/markdown" href="/guarded-copy">';
  site.intercept({ path: "/wall" }).reply(200, `<html><head><title>Request blocked</title>${link}</head></html>`, { headers });
  site.intercept({ path: "/guarded-copy" }).reply(200, "unreachable");
  const wall = await fetchWebPage(origin + "/wall");
  assert.equal(wall.status, "blocked");
  assert.ok(mockAgent.pendingInterceptors().some(i => i.path === "/guarded-copy"));
  for (const [code, reason] of [[401, "login_redirect"], [403, "waf"], [451, "geo_block"]] as const) {
    const html = `<html><head>${link.replace("guarded-copy", "copy-" + code)}</head></html>`;
    site.intercept({ path: "/shell-" + code }).reply(200, html, { headers });
    site.intercept({ path: "/copy-" + code }).reply(code, "");
    const result = await fetchWebPage(origin + "/shell-" + code);
    assert.equal(result.status, "blocked");
    assert.equal(result.blockKind, reason);
    assert.equal(result.httpStatus, code);
  }
});

test("detail metadata survives a refused alternate without keeping a substitute body", async () => {
  const page = `<html><head><title>Report</title><link rel="alternate" type="text/markdown" href="/refused.md"></head>
    <body><article><h1>Report</h1><p>${"A detailed report on the local market. ".repeat(18)}</p></article></body></html>`;
  mockAgent.get(origin).intercept({ path: "/with-copy" }).reply(200, page, { headers: { "content-type": "text/html" } });
  mockAgent.get(origin).intercept({ path: "/refused.md" }).reply(403, "No");
  const result = await fetchDetail(origin + "/with-copy", source("rss", { detail: { titleSelector: "h1" } }),
    { title: true, date: false, summary: false, body: true });
  assert.equal(result.title, "Report");
  assert.equal(result.body, null);
});

test("RSS, HTML and JSON listings recover from a dropped connection, a second drop fails", async () => {
  for (const [kind, path, body] of [
    ["rss", "/rss.xml", xml],
    ["web_list", "/blog", '<a href="/blog/post"><h3>A new post</h3><p>October 02, 2026</p></a>'],
    ["json_list", "/items", JSON.stringify([{ title: "A new post", url: origin + "/post" }])],
  ] as const) {
    mockAgent.get(origin).intercept({ path }).replyWithError(dropped());
    mockAgent.get(origin).intercept({ path }).reply(200, body);
    const items = kind === "rss" ? (await fetchRss(source(kind, { feedUrl: origin + path }))).candidates
      : kind === "web_list" ? await fetchWebList(source(kind, { url: origin + path, parseMode: "html", itemSelector: "a:has(h3)", titleSelector: "h3", publishedAtSelector: "p", publishedAtUtcOffset: "+00:00" }))
      : await fetchJsonList(source(kind, { url: origin + path, titlePaths: ["title"], urlTemplate: "{raw:url}" }));
    assert.equal(items.length, 1, kind);
    assert.match(items[0]!.title, /^A new /);
  }
  const failure = dropped("Socket closed");
  mockAgent.get(origin).intercept({ path: "/twice" }).replyWithError(failure).times(2);
  mockAgent.get(origin).intercept({ path: "/twice" }).reply(200, "Must not be read");
  await assert.rejects(fetchListing(origin + "/twice"), (error: Error) => (error.cause as NodeJS.ErrnoException)?.code === failure.code);
  assert.equal(mockAgent.pendingInterceptors().filter(i => i.path === "/twice").length, 1);
});

test("YouTube's intermittent 404 is retried with the same validators and accepts a valid 304", async () => {
  const s = source("rss", { feedUrl: youtube + channelPath });
  mockAgent.get(youtube).intercept({ path: channelPath }).reply(200, xml, { headers: { etag: '"saved"' } });
  const first = await fetchRss(s);
  assert.equal(first.candidates.length, 1);
  s.cursor = { rss: first.validator };
  for (const status of [404, 304]) {
    mockAgent.get(youtube).intercept({ path: channelPath, headers: { "if-none-match": '"saved"' } }).reply(status, "");
  }
  const second = await fetchRss(s);
  assert.equal(second.notModified, true);
  assert.deepEqual(second.candidates, []);
  assert.equal(second.validator.etag, '"saved"');
});

test("upstream 500 is retried once, but ordinary missing URLs and access/rate refusals are read once", async () => {
  mockAgent.get(origin).intercept({ path: "/temporary" }).reply(500, "Temporary error");
  mockAgent.get(origin).intercept({ path: "/temporary" }).reply(200, "Recovered");
  assert.equal((await fetchListing(origin + "/temporary")).text(), "Recovered");
  for (const [host, path, status] of [
    [origin, "/missing", 404], [origin, "/auth", 401], [origin, "/verify", 403], [origin, "/rate", 429],
    ["https://www.youtube.com.evil.invalid", channelPath, 404], [youtube, "/watch?v=missing", 404],
  ] as const) {
    let hits = 0;
    mockAgent.get(host).intercept({ path }).reply(status, () => { hits++; return "Refused"; }).persist();
    assert.equal((await fetchListing(host + path)).status, status);
    assert.equal(hits, 1, host + path);
  }
});

test("a Retry-After on a transient status stops the retry and holds other listings on that origin", async () => {
  const site = "https://backoff.invalid";
  mockAgent.get(site).intercept({path: "/feed"}).reply(503, "later", { headers: { "retry-after": "120" } });
  mockAgent.get(site).intercept({path: "/feed"}).reply(200, "too early");
  assert.equal((await fetchListing(site + "/feed")).status, 503);
  await assert.rejects(fetchListing(site + "/other"), /cooldown/);
  const rate = "https://limited.invalid";
  mockAgent.get(rate).intercept({path: "/feed"}).reply(429, "slow");
  assert.equal((await fetchListing(rate + "/feed")).status, 429);
  await assert.rejects(fetchListing(rate + "/feed"), /cooldown/);
});

test("a second feed cannot send through a redirect to a paused listing origin", async () => {
  const paused = "https://paused.invalid";
  const entry = "https://start.invalid";
  const step = "https://step.invalid";
  mockAgent.get(paused).intercept({ path: "/limit" }).reply(429, "later");
  mockAgent.get(entry).intercept({ path: "/feed" }).reply(302, "", { headers: { location: step + "/next" } });
  mockAgent.get(step).intercept({ path: "/next" }).reply(307, "", { headers: { location: paused + "/nested" } });
  mockAgent.get(paused).intercept({ path: "/nested" }).reply(200, "too early");
  assert.equal((await fetchListing(paused + "/limit")).status, 429);
  await assert.rejects(fetchListing(entry + "/feed"), /cooldown/);
  assert.ok(mockAgent.pendingInterceptors().some(i => i.path === "/nested"));
});

test("a redirect carrying Retry-After must not trigger an immediate follow-up", async () => {
  const site = "https://deferred.invalid";
  mockAgent.get(site).intercept({ path: "/from" }).reply(302, "", {
    headers: { location: "/postponed", "retry-after": "120" },
  });
  mockAgent.get(site).intercept({ path: "/postponed" }).reply(200, "too early");
  await assert.rejects(fetchListing(site + "/from"), /cooldown/);
  await assert.rejects(fetchListing(site + "/postponed"), /cooldown/);
  assert.ok(mockAgent.pendingInterceptors().some(i => i.path === "/postponed"));
});

test("a refusal with an oversized body still stops later listings", async () => {
  const site = "https://size.invalid";
  mockAgent.get(site).intercept({ path: "/limited" }).reply(429, "response too large");
  mockAgent.get(site).intercept({ path: "/another" }).reply(200, "too early");
  await assert.rejects(fetchListing(site + "/limited", { maxBytes: 1 }), /too large/);
  await assert.rejects(fetchListing(site + "/another"), /cooldown/);
  assert.ok(mockAgent.pendingInterceptors().some(i => i.path === "/another"));
});

test("free metadata reads and list reads honor each other's pauses without extra retries", async () => {
  const a = "https://metadata.invalid", b = "https://updates.invalid";
  const detail = (site: string, path: string) => fetchDetail(site + path, source("web_list", {
    url: site + "/news", detail: { publishedAtSelector: "time", publishedAtAuthoritative: true },
  }), { date: true, title: false, summary: false });
  mockAgent.get(a).intercept({ path: "/post" }).reply(429, "later");
  mockAgent.get(a).intercept({ path: "/news" }).reply(200, "early");
  await assert.rejects(detail(a, "/post"), /429/);
  await assert.rejects(fetchListing(a + "/news"), /cooldown/);
  mockAgent.get(b).intercept({ path: "/news" }).reply(503, "later", { headers: { "retry-after": "60" } });
  mockAgent.get(b).intercept({ path: "/untouched" }).reply(200, "early");
  assert.equal((await fetchListing(b + "/news")).status, 503);
  await assert.rejects(detail(b, "/untouched"), /cooldown/);
  const c = "https://single.invalid";
  mockAgent.get(c).intercept({ path: "/once" }).reply(500, "temporary");
  mockAgent.get(c).intercept({ path: "/once" }).reply(200, "must not retry");
  await assert.rejects(detail(c, "/once"), /500/);
  for (const path of ["/news", "/untouched", "/once"]) {
    assert.ok(mockAgent.pendingInterceptors().some(i => i.path === path));
  }
});

test("queued listings observe a hold before dispatch, even through a different entry point", async () => {
  const site = "https://queued.invalid";
  const entry = "https://entry.invalid";
  const started = Promise.withResolvers<void>();
  const reply = Promise.withResolvers<string>();
  mockAgent.get(entry).intercept({ path: "/start" }).reply(302, "", { headers: { location: site + "/detail" } });
  mockAgent.get(site).intercept({ path: "/detail" }).reply(503, () => {
    started.resolve();
    return reply.promise;
  }, { headers: { "retry-after": "60" } });
  mockAgent.get(site).intercept({ path: "/queued" }).reply(200, "too early");
  setOriginConcurrencyLimit(1);
  try {
    const through = fetchListing(entry + "/start");
    await started.promise;
    const held = assert.rejects(fetchListing(site + "/queued"), /cooldown/);
    reply.resolve("wait");
    assert.equal((await through).status, 503);
    await held;
    await assert.rejects(fetchListing(entry + "/other"), /cooldown/);
    assert.ok(mockAgent.pendingInterceptors().some(i => i.path === "/queued"));
  } finally {
    reply.resolve("");
    setOriginConcurrencyLimit(8);
  }
});
