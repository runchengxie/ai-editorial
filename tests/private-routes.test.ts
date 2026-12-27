import { createHmac } from "node:crypto";
import { ADMIN } from "@aihot/site";
import { SIGN_IN_HOME } from "@aihot/contracts/admin";
import { config } from "@aihot/backend/config";
// Malformed optional client data must not break cookie parsing or drop valid ingest entries;
// neither malformed cookies nor forged sessions grant administrative access.
import { tag } from "./setup.ts";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { sha256 } from "@aihot/backend/lib/ids";
import { parseCookies, sessionPrincipal } from "@aihot/backend/admin/auth";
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

test("an unrelated malformed cookie leaves a real admin session usable without admitting invalid sessions", async t => {
  const previousPassword = config.adminPassword;
  t.after(() => { config.adminPassword = previousPassword; });
  const token = `session-${tag()}`;
  const [user] = await sql<{ id: number }[]>`INSERT INTO admin_users (display_name) VALUES ('Cookie test') RETURNING id`;
  config.adminPassword = "private-route-test-password";
  const binding = createHmac("sha256", process.env.SESSION_SECRET!).update(JSON.stringify(["admin-session-v1", "password", config.adminPassword])).digest("hex");
  await sql`INSERT INTO admin_sessions (id_hash, user_id, csrf_token, expires_at, auth_method, auth_binding)
            VALUES (${sha256(token)}, ${user!.id}, 'cookie-test-csrf', now() + interval '1 hour', 'password', ${binding})`;

  for (const cookie of ["unrelated=%", "aihot_admin=%; unrelated=%E0%A4", "aihot_admin=forged; unrelated=%"]) {
    const denied = await app.inject({ url: "/api/admin/preview", headers: { cookie } });
    assert.equal(denied.statusCode, 401);
    assert.equal(denied.headers["cache-control"], "private, no-store");
  }

  const headers = { cookie: `unrelated=%; aihot_admin=${token}; another=%E0%A4` };
  assert.equal((await sessionPrincipal(headers.cookie))?.name, "Cookie test");
  const me = await app.inject({ url: "/api/admin/preview", headers });
  if (!ADMIN) {
    // No admin sign-in here: the session is not a way into gray pages (its missing routes: preview.standalone.test.ts).
    assert.equal(me.statusCode, 401);
    return;
  }
  assert.equal(me.statusCode, 200);
  assert.equal(me.json().name, "Cookie test");
  assert.deepEqual(Object.keys(me.json()), ["name"]);
  const signedIn = await app.inject({ url: "/api/auth/login?return=%2Fadmin%2Fcontent", headers });
  assert.equal(signedIn.statusCode, 302);
  assert.equal(signedIn.headers.location, "/admin/content", "a live session skips the sign-in page");
  // The skip stays on this site, whatever the return asks for: any path here (a preview page too), else home.
  for (const [target, location] of [
    ["javascript:alert(1)", SIGN_IN_HOME], ["data:text/html,x", SIGN_IN_HOME], ["//evil.example/admin", SIGN_IN_HOME],
    ["/\\evil.example", SIGN_IN_HOME], ["/\t/evil.example", SIGN_IN_HOME], ["https://127.0.0.1:8080/admin/x", "/admin/x"],
    // Dot segments resolve away and can leave "//" in front: what is returned is what must stay here.
    ["/x/..//evil.example", SIGN_IN_HOME], ["/%2e%2e//evil.example", SIGN_IN_HOME], ["https://127.0.0.1/x/..//evil.example", SIGN_IN_HOME],
    ["/all?page=2", "/all?page=2"], [`/${"a".repeat(5000)}`, SIGN_IN_HOME],
  ]) {
    const skipped = await app.inject({ url: `/api/auth/login?return=${encodeURIComponent(target!)}`, headers });
    assert.equal(skipped.headers.location, location, target!.slice(0, 40));
  }
  const write = await app.inject({ method: "POST", url: "/api/admin/sources", headers, payload: {} });
  assert.equal(write.statusCode, 403, "the usable session still needs CSRF for writes");

  // The form parser now in front of sign-out keeps its size limit, and refuses before the session is touched.
  const oversized = await app.inject({ method: "POST", url: "/api/auth/logout", headers: { ...headers, "content-type": "application/x-www-form-urlencoded" }, payload: `x=${"a".repeat(20_000)}` });
  assert.equal(oversized.statusCode, 413);
  assert.equal((await app.inject({ url: "/api/admin/preview", headers })).statusCode, 200);
  // The sign-out button is a plain HTML form: the browser sends this content type even with an empty body.
  const logout = await app.inject({ method: "POST", url: "/api/auth/logout", headers: { ...headers, "content-type": "application/x-www-form-urlencoded" }, payload: "" });
  assert.equal(logout.statusCode, 303);
  const ended = await app.inject({ url: "/api/admin/preview", headers });
  assert.equal(ended.statusCode, 401);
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
