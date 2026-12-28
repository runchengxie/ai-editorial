// All requests, including exact GitHub origins, go to an in-memory dispatcher.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, mock as testMock, test } from "node:test";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { config } from "@aihot/backend/config";
import { fetchConditionalListing, fetchListing } from "@aihot/backend/sources/listing-fetch";
import { fetchJsonList } from "@aihot/backend/sources/json-list";

const dispatcher = getGlobalDispatcher();
const previous = { allowPrivateNetworkFetch: config.allowPrivateNetworkFetch, egressProxyUrl: config.egressProxyUrl };
const mock = new MockAgent();
mock.disableNetConnect();
setGlobalDispatcher(mock);
const originalData = config.dataDir;
const scratch = mkdtempSync(join(tmpdir(), "source-policy-"));
config.dataDir = scratch;
config.allowPrivateNetworkFetch = true;
config.egressProxyUrl = null;
after(async () => {
  config.dataDir = originalData;
  rmSync(scratch, { recursive: true });
  testMock.restoreAll();
  Object.assign(config, previous);
  setGlobalDispatcher(dispatcher);
  await mock.close();
});

const github = "https://api.github.com";
const api = mock.get(github);
let now = Date.UTC(2030, 0, 1);
testMock.method(Date, "now", () => now);
beforeEach(async () => {
  now += 86_400_000;
  api.intercept({ path: "/ready" }).reply(200, "");
  await fetchListing(github + "/ready");
});

function source(project: string): Parameters<typeof fetchJsonList>[0] {
  return {
    id: "fixture-" + project, name: project, kind: "json_list", tier: "T1", participation_mode: "editorial",
    uses: [], interval_minutes: 240, enabled: true, cursor: null, fail_count: 0,
    config: { url: github + "/repos/example/" + project + "/releases", titlePaths: ["name"], urlTemplate: "{raw:url}" },
  };
}

function releases(project: string) {
  return fetchJsonList(source(project));
}

test("a conditional 304 holds all queued releases when the GitHub quota is exhausted", async () => {
  const path = "/repos/example/conditional/releases";
  const input = source("conditional");
  const headers = { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(now / 1000 + 60) };
  api.intercept({ path }).reply(200, "[]", { headers: { etag: '"v1"' } });
  api.intercept({ path, headers: { "if-none-match": '"v1"' } }).reply(304, "", { headers });
  api.intercept({ path: "/resume" }).reply(200, "resumed");
  const first = await fetchConditionalListing(github + path, input, {});
  assert.equal(first.notModified, false);
  const revalidate = fetchConditionalListing(github + path, { ...input, cursor: { listing: first.validator } }, {});
  const next = fetchListing(github + "/resume");
  const held = assert.rejects(next, /cooldown/);
  const unchanged = await revalidate;
  assert.equal(unchanged.notModified, true);
  assert.equal(unchanged.validator.etag, '"v1"');
  await held;
  now += 60_000;
  assert.equal((await fetchListing(github + "/resume")).text(), "resumed");
});

test("an exhausted 403 holds a queued release feed until reset without consuming the next response", async () => {
  const headers = { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(now / 1000 + 180) };
  const started = Promise.withResolvers<void>();
  const reply = Promise.withResolvers<string>();
  api.intercept({ path: "/repos/example/first/releases" }).reply(403, () => {
    started.resolve();
    return reply.promise;
  }, { headers });
  api.intercept({ path: "/repos/example/next/releases" }).reply(200, "[]");
  const first = assert.rejects(releases("first"), /HTTP 403/);
  await started.promise;
  const next = assert.rejects(releases("next"), /cooldown/);
  reply.resolve("limited");
  await Promise.all([first, next]);
  now += 179_999;
  await assert.rejects(releases("next"), /cooldown/);
  now += 1_001;
  assert.deepEqual(await releases("next"), []);
});

test("the last successful reply is usable, but a different path waits for its new quota", async () => {
  const headers = { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(now / 1000 + 90) };
  api.intercept({ path: "/last" }).reply(200, "usable", { headers });
  api.intercept({ path: "/resume" }).reply(200, "ok");
  assert.equal((await fetchListing(github + "/last")).text(), "usable");
  await assert.rejects(fetchListing(github + "/resume"), /cooldown/);
  const other = "https://api.github.com.example.invalid";
  mock.get(other).intercept({ path: "/feed" }).reply(200, "other", { headers }).times(2);
  for (let i = 0; i < 2; i++) assert.equal((await fetchListing(other + "/feed")).text(), "other");
  now += 91_000;
  assert.equal((await fetchListing(github + "/resume")).status, 200);
});

test("a GitHub 429 honors the later of Retry-After and an exhausted quota reset", async () => {
  for (const [retry, reset] of [[5, 180], [180, 5]]) {
    const headers = { "retry-after": String(retry), "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(now / 1000 + reset) };
    const path = "/quota-" + reset;
    api.intercept({ path }).reply(429, "", { headers });
    api.intercept({ path }).reply(200, "ok");
    assert.equal((await fetchListing(github + path)).status, 429);
    now += 179_999;
    await assert.rejects(fetchListing(github + path), /cooldown/);
    now += 1_001;
    assert.equal((await fetchListing(github + path)).text(), "ok");
  }
});

test("unknown limits pause, grow on refusal, stop growing at 16 minutes and recover after success", async () => {
  for (const [index, wait] of [60, 120, 240, 480, 960, 960, 60].entries()) {
    const path = "/limited-" + index;
    const headers = { "x-ratelimit-remaining": "0", "x-ratelimit-reset": index === 0 ? "unknown" : "1" };
    api.intercept({ path }).reply(index === 0 ? 403 : 429, "", { headers });
    assert.ok([403, 429].includes((await fetchListing(github + path)).status));
    now += wait * 1000 - 1;
    await assert.rejects(fetchListing(github + path), /cooldown/);
    now += 1;
    if (index === 5) {
      api.intercept({ path }).reply(200, "reset");
      assert.equal((await fetchListing(github + path)).status, 200);
    }
  }
});

test("a 403 without a reset pauses other releases, even without a rate-limit classification", async () => {
  api.intercept({ path: "/denied" }).reply(403, "");
  api.intercept({ path: "/later" }).reply(200, "");
  assert.equal((await fetchListing(github + "/denied")).status, 403);
  now += 59_999;
  await assert.rejects(fetchListing(github + "/later"), /cooldown/);
  now += 1;
  assert.equal((await fetchListing(github + "/later")).status, 200);
});

test("a redirect into the API queues behind a direct read and sees its refusal", async () => {
  const origin = "https://launcher.invalid";
  const started = Promise.withResolvers<void>();
  const redirect = Promise.withResolvers<void>();
  const reply = Promise.withResolvers<string>();
  api.intercept({ path: "/refusal" }).reply(429, () => {
    started.resolve();
    return reply.promise;
  });
  mock.get(origin).intercept({ path: "/releases" }).reply(302, () => {
    redirect.resolve();
    return "";
  }, { headers: { location: github + "/target" } });
  api.intercept({ path: "/target" }).reply(200, "after reset");
  const direct = fetchListing(github + "/refusal");
  await started.promise;
  const held = assert.rejects(fetchListing(origin + "/releases"), /cooldown/);
  await redirect.promise;
  await new Promise<void>(resolve => setImmediate(resolve));
  reply.resolve("slow down");
  assert.equal((await direct).status, 429);
  await held;
  now += 60_000;
  assert.equal((await fetchListing(github + "/target")).text(), "after reset");
});

test("consecutive GitHub hops release their slots and respect quota on the redirect itself", async () => {
  api.intercept({ path: "/move" }).reply(301, "", { headers: { location: "/new" } });
  api.intercept({ path: "/new" }).reply(200, "moved");
  assert.equal((await fetchListing(github + "/move", { timeoutMs: 3000 })).text(), "moved");
  api.intercept({ path: "/empty" }).reply(307, "", {
    headers: { location: "/later", "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(now / 1000 + 75) },
  });
  api.intercept({ path: "/later" }).reply(200, "recovered");
  await assert.rejects(fetchListing(github + "/empty"), /cooldown/);
  now += 74_999;
  await assert.rejects(fetchListing(github + "/later"), /cooldown/);
  now++;
  assert.equal((await fetchListing(github + "/later")).text(), "recovered");
});

test("nonzero quota leaves reset inactive and a transport failure releases the queue", async () => {
  const headers = { "x-ratelimit-remaining": "1", "x-ratelimit-reset": String(now / 1000 + 90) };
  api.intercept({ path: "/unit" }).reply(200, "ok", { headers });
  api.intercept({ path: "/broken" }).replyWithError(new Error("fixture failure"));
  api.intercept({ path: "/sibling" }).reply(200, "recovered");
  assert.equal((await fetchListing(github + "/unit")).text(), "ok");
  const failed = assert.rejects(fetchListing(github + "/broken"), /fetch failed/);
  const next = fetchListing(github + "/sibling");
  await failed;
  assert.equal((await next).text(), "recovered");
});

test("time spent waiting consumes the original deadline and expired jobs never send", async t => {
  const started = Promise.withResolvers<void>();
  const reply = Promise.withResolvers<string>();
  api.intercept({ path: "/slow" }).reply(200, () => {
    started.resolve();
    return reply.promise;
  });
  api.intercept({ path: "/expired" }).reply(200, "not consumed");
  api.intercept({ path: "/following" }).reply(200, "next");
  const order: string[] = [];
  const first = fetchListing(github + "/slow").then(res => { order.push("first"); return res; });
  await started.promise;
  const timer = new AbortController();
  const timeout = AbortSignal.timeout;
  t.mock.method(AbortSignal, "timeout", (ms: number) => ms === 10 ? timer.signal : timeout(ms));
  const expired = fetchListing(github + "/expired", { timeoutMs: 10 });
  const following = fetchListing(github + "/following").then(res => { order.push("following"); return res; });
  timer.abort(new DOMException("Expired in queue", "TimeoutError"));
  await assert.rejects(expired, { name: "TimeoutError" });
  reply.resolve("");
  assert.equal((await first).status, 200);
  assert.equal((await following).text(), "next");
  assert.deepEqual(order, ["first", "following"]);
  assert.equal((await fetchListing(github + "/expired")).text(), "not consumed");
});
