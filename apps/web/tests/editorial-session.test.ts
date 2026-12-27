// The production web listener and the API run on separate ports. The API fixture supplies
// only the private reads needed by the workbench. No database or provider is contacted.
import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium, expect, webkit } from "@playwright/test";
import { fakeApi, startWebServer, visit } from "./web-server.ts";

test("the private workbench forwards the session, stays uncached and remembers language", async (t) => {
  const web = await startWebServer(fakeApi((url, res, req) => {
    if (!url.pathname.startsWith("/api/admin/")) return;
    res.setHeader("Cache-Control", "private, no-store");
    if (!req.headers.cookie?.includes("aihot_admin=fixture")) {
      res.statusCode = 401;
      return { code: "unauthorized" };
    }
    if (url.pathname === "/api/admin/page-access") return { name: "Editor" };
    if (url.pathname === "/api/admin/me") return { name: "Editor", csrf: "test-private-csrf", dev: false };
    if (url.pathname === "/api/admin/editorial/topics") return { rows: [], nextCursor: null };
  }));
  t.after(() => web.stop());
  const url = web.origin + "/admin/editorial";
  for (const path of [url, url + ".data"]) {
    const authorized = await fetch(path, { headers: { cookie: "aihot_admin=fixture" } });
    assert.equal(authorized.status, 200);
    assert.equal(authorized.headers.get("cache-control"), "private, no-store");
    assert.equal(authorized.headers.get("x-accel-expires"), "0");
    assert.match(await authorized.text(), /test-private-csrf/);
    const anonymous = await fetch(path);
    assert.equal(anonymous.status, 404);
    assert.equal(anonymous.headers.get("cache-control"), "private, no-store");
    assert.doesNotMatch(await anonymous.text(), /test-private-csrf/);
  }
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage();
      await page.context().addCookies([{ name: "aihot_admin", value: "fixture", url: web.origin }]);
      await visit(page, url);
      await expect(page.getByRole("heading", { name: "Editorial workbench" })).toBeVisible();
      await page.getByLabel("Language").selectOption("zh-CN");
      await expect(page.getByRole("heading", { name: "资讯采编工作台" })).toBeVisible();
      await page.reload();
      await expect(page.getByRole("heading", { name: "资讯采编工作台" })).toBeVisible();
    } finally {
      await browser.close();
    }
  }
});
