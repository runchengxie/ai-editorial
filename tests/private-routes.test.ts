// Malformed optional client data must not break cookie parsing or drop valid ingest entries;
// neither malformed cookies nor forged sessions grant administrative access.
import { tag } from "./setup.ts";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { parseCookies } from "@aihot/backend/admin/auth";
import { closeDb, sql } from "@aihot/backend/db";
import { stopBoss } from "@aihot/backend/jobs/queue";
import { SERVER_MODULES } from "@aihot/site/modules/server";
import { installModules } from "@aihot/backend/modules";
import { buildApp } from "../apps/api/src/app.ts";

process.env.INGEST_TOKEN = "private-route-test-ingest-token";
installModules(SERVER_MODULES);
const app = await buildApp({ originCache: { listenDb: false } });
after(async () => {
  await app.close();
  installModules([]);
  await stopBoss();
  await closeDb();
});

test("malformed cookies leave valid cookies readable and never admit preview/admin access", async () => {
  assert.deepEqual(parseCookies("unrelated=%; aihot_reader=valid-token; another=%E0%A4"), { aihot_reader: "valid-token" });

  for (const path of ["/api/admin/preview", "/api/admin/page-access"]) {
    for (const cookie of ["unrelated=%", "aihot_admin=legacy-session; unrelated=%E0%A4", "aihot_reader=forged; unrelated=%"]) {
      const denied = await app.inject({ url: path, headers: { cookie } });
      assert.equal(denied.statusCode, 401, `${path} ${cookie}`);
      assert.equal(denied.headers["cache-control"], "private, no-store", path);
    }
  }

  const headers = { cookie: "aihot_admin=legacy-session; unrelated=%E0%A4" };
  for (const [method, url] of [
    ["GET", "/api/admin/me"],
    ["GET", "/api/admin/sources"],
    ["POST", "/api/admin/sources"],
    ["GET", "/api/admin/editorial/topics"],
  ] as const) {
    const response = await app.inject({ method, url, headers });
    assert.equal(response.statusCode, 401, url);
    assert.match(String(response.headers["cache-control"]), /no-store/);
  }
  const login = await app.inject({ url: "/api/auth/login?return=%2Fadmin", headers });
  assert.equal(login.statusCode, 302);
  assert.match(String(login.headers.location), /^\/admin\/login[?]/);
  assert.equal(login.headers["cache-control"], "no-store");
});

test("ingest skips malformed entries and still accepts and deduplicates the valid entries in their batch", async () => {
  const sourceId = `ingest-${tag()}`;
  const url = `https://example.com/${sourceId}`;
  const payload = {
    sourceId,
    items: [null, false, 7, "invalid", [], {}, { title: "valid", url }, null, { title: "duplicate", url: `${url}?utm_source=duplicate` }],
  };
  const denied = await app.inject({ method: "POST", url: "/api/ingest/items", payload });
  assert.equal(denied.statusCode, 401);
  const headers = { authorization: `Bearer ${process.env.INGEST_TOKEN}` };
  const first = await app.inject({ method: "POST", url: "/api/ingest/items", headers, payload });
  assert.equal(first.statusCode, 200);
  assert.deepEqual(first.json(), { ok: true, created: 1 });
  const again = await app.inject({ method: "POST", url: "/api/ingest/items", headers, payload });
  assert.equal(again.statusCode, 200);
  assert.deepEqual(again.json(), { ok: true, created: 0 });
  const articles = await sql<{ title: string; url: string }[]>`SELECT title, url FROM articles WHERE source_id = ${sourceId}`;
  assert.deepEqual(articles.map((row) => ({ ...row })), [{ title: "valid", url }]);
  const [source] = await sql<{ participation_mode: string }[]>`SELECT participation_mode FROM sources WHERE id = ${sourceId}`;
  assert.equal(source!.participation_mode, "isolated");
});
