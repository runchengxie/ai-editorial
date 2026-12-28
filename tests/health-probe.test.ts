import "./setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { closeDb } from "@aihot/backend/db";
import { installModules } from "@aihot/backend/modules";
import { SERVER_MODULES } from "@aihot/site/modules/server";
import { createHttpServer } from "../apps/api/src/http/server.ts";

test("the public health probe leaves editorial schedules private and tolerates unavailable modules", async (t) => {
  const { app: api } = createHttpServer("api");
  const { app: media } = createHttpServer("media");
  t.after(async () => {
    await Promise.all([api.close(), media.close()]);
    installModules([]);
    await closeDb();
  });
  const url = "/api/health";
  const headers = { "user-agent": "aihot-watchdog-probe/1.0" };
  installModules(SERVER_MODULES);
  const ordinary = await api.inject({ url, headers });
  assert.equal(ordinary.statusCode, 200);
  assert.equal(ordinary.headers["cache-control"], "no-store");
  assert.equal("watchdog" in ordinary.json(), false);

  let calls = 0;
  const schedule = { eventId: "public-demo", from: 10, until: 20, postedAt: 12, historyOnly: true };
  installModules([
    { name: "offline", watchdog: async () => { throw new Error("private failure"); } },
    { name: "demo", watchdog: async () => { calls++; return schedule; } },
  ]);
  assert.equal("watchdog" in (await api.inject({ url })).json(), false);
  assert.equal("watchdog" in (await media.inject({ url, headers })).json(), false);
  assert.equal(calls, 0);
  const probe = await api.inject({ url, headers });
  assert.equal(calls, 1);
  assert.equal(probe.statusCode, 200);
  assert.equal(probe.headers["cache-control"], "no-store");
  assert.deepEqual(probe.json().watchdog, { demo: schedule });
  assert.equal(probe.json().db, "ok");
  assert.doesNotMatch(probe.body, /private failure/);
});
