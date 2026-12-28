import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { chromium, expect, webkit } from "@playwright/test";
import {
  appendClaims,
  exportReview,
} from "../../../packages/editorial-workbench/backend/company-events.ts";
import {
  exampleClaims,
  exampleReview,
} from "../../../packages/editorial-workbench/web/review-example.ts";
import { fakeApi, startWebServer, visit } from "./web-server.ts";

const route = "/admin/company-evidence";
const privateText = "UNSENT-" + "x".repeat(160);
function localFile() {
  const db = new DatabaseSync(":memory:");
  try {
    const [first, correction] = structuredClone(exampleClaims);
    first!.effective = null;
    correction!.note = privateText;
    correction!.evidence[0]!.source = "https://example.invalid/" + privateText;
    correction!.evidence[0]!.location = '<img src="/must-not-load">';
    appendClaims(db, { schema: "company-events.v1", claims: [first, correction] });
    return {
      name: "local.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(exportReview(db))),
    };
  } finally {
    db.close();
  }
}

test("company evidence requires a private session and replays only the loaded snapshot", async (t) => {
  const web = await startWebServer(
    fakeApi((url, res, req) => {
      if (!url.pathname.startsWith("/api/admin/")) return;
      if (!req.headers.cookie?.includes("aihot_admin=fixture")) {
        res.statusCode = 401;
        return {};
      }
      if (url.pathname === "/api/admin/page-access") return { name: "Editor" };
      if (url.pathname === "/api/admin/me")
        return { name: "Editor", csrf: "never-needed-for-review" };
      if (url.pathname === "/api/admin/editorial/topics") return { rows: [], nextCursor: null };
    }),
  );
  t.after(() => web.stop());
  for (const suffix of ["", ".data"]) {
    const url = web.origin + route + suffix;
    for (const signedIn of [true, false]) {
      const response = await fetch(
        url,
        signedIn ? { headers: { cookie: "aihot_admin=fixture" } } : {},
      );
      assert.equal(response.status, signedIn ? 200 : 404);
      assert.equal(response.headers.get("cache-control"), "private, no-store");
      assert.equal(response.headers.get("x-accel-expires"), "0");
      assert.doesNotMatch(await response.text(), /never-needed-for-review|UNSENT-|demo-01/);
    }
  }

  for (const engine of [chromium, webkit]) {
    await t.test(
      engine.name() + " keeps local claims private across cutoffs and replacements",
      async () => {
        const browser = await engine.launch();
        try {
          const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
          await page
            .context()
            .addCookies([{ name: "aihot_admin", value: "fixture", url: web.origin }]);
          await visit(page, web.origin + "/admin/editorial");
          await page
            .getByRole("main")
            .getByRole("link", { name: "Review company evidence" })
            .click();
          await expect(
            page.getByRole("heading", { name: "Review company evidence" }),
          ).toBeVisible();
          const network: string[] = [];
          const errors: string[] = [];
          page.on("pageerror", (e) => errors.push(e.message));
          page.on("request", (r) => {
            if (
              r.method() !== "GET" ||
              !r.url().startsWith(web.origin + "/") ||
              /UNSENT-|must-not-load|demo-01|local.json/.test(r.url())
            )
              network.push(r.url());
          });
          await page.getByRole("button", { name: "View the example" }).click();
          const article = page.getByRole("article");
          await expect(
            article.getByText("Only X1 samples arrived.", { exact: true }),
          ).toBeVisible();
          await article.getByRole("button", { name: /^Event type/ }).click();
          await expect(
            article.getByRole("heading", { name: /Source excerpts · 2 · Event type/ }),
          ).toBeVisible();
          await article.getByRole("button", { name: "Source excerpts · 2" }).click();
          await expect(article.getByRole("heading", { name: /Source excerpts/ })).toBeFocused();
          await article.getByRole("button", { name: /^Company/ }).click();
          await expect(
            article.getByRole("heading", { name: /Source excerpts · 2 · Company/ }),
          ).toBeVisible();
          await expect(article.getByText("Counterevidence", { exact: true })).toHaveCount(1);
          const chooser = page.getByLabel("Version history");
          await chooser.selectOption({ label: "Version 1" });
          await expect(article.getByText("Earlier version")).toBeVisible();
          await expect(article.getByText("Customer · Test log")).not.toBeVisible();
          const cutoff = page.getByLabel("Known by (inclusive)");
          await cutoff.fill("2026-02-04T13:59:59.999Z");
          await expect(chooser.locator("option")).toHaveCount(1);
          await expect(page.getByRole("button", { name: "With counterevidence 0" })).toBeVisible();
          await expect(page.getByRole("button", { name: "Missing times 0" })).toBeVisible();
          await cutoff.fill("2026-02-04T15:00:00+01:00");
          await expect(article.getByText("Customer · Test log")).toBeVisible();
          const kinds = page.getByRole("combobox", { name: "Event type" });
          await kinds.selectOption("sample_shipping");
          await cutoff.fill("2026-02-03");
          await expect(article).toHaveCount(0);
          await expect(kinds.locator("option:checked")).toHaveText("Unavailable at this cutoff");
          await cutoff.fill("2026-02-04T14:00:00Z");
          await expect(kinds).toHaveValue("sample_shipping");
          await expect(article.getByText("Customer · Test log")).toBeVisible();
          await cutoff.fill("2026-02-30");
          await expect(page.getByText(/Enter a valid date/)).toBeVisible();
          await expect(article).toHaveCount(0);
          await cutoff.fill("2025-03-01");
          await expect(
            page.getByText("No claims match this cutoff and these filters."),
          ).toBeVisible();
          await page.getByRole("button", { name: "Reset filters" }).click();
          await page.getByRole("button", { name: "Missing times 1" }).click();
          await expect(article.getByText(/For review only/)).toBeVisible();
          await expect(article.getByText("Manual summary")).toBeVisible();

          const files = page.locator('input[type="file"]');
          await files.setInputFiles(localFile());
          await expect(article.getByText(privateText, { exact: false }).first()).toBeVisible();
          await expect(article.getByText('<img src="/must-not-load">')).toBeVisible();
          await expect(article.getByRole("link")).toHaveCount(0);
          await expect(article.getByRole("img")).toHaveCount(0);
          await expect(chooser.locator("option")).toHaveCount(2);
          await cutoff.fill("2026-02-05");
          await expect(chooser.locator("option")).toHaveCount(1);
          await expect(article.getByText("Previous value", { exact: false })).toHaveCount(0);
          await page.getByRole("searchbox").fill(privateText);
          await expect(article).toBeVisible();
          await page.getByLabel("Language").selectOption("zh-CN");
          await expect(page.getByRole("heading", { name: "企业证据审阅" })).toBeVisible();
          for (const width of [320, 390, 960, 1280]) {
            await page.setViewportSize({ width, height: 800 });
            assert.ok(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
              "fits " + width,
            );
          }
          await expect(page).toHaveURL(web.origin + route);
          assert.doesNotMatch(
            await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
            /UNSENT-|local.json/,
          );
          await files.setInputFiles({
            name: "bad.json",
            mimeType: "application/json",
            buffer: Buffer.from(JSON.stringify({ ...exampleReview, claims: [] })),
          });
          await expect(page.getByRole("alert")).toBeVisible();
          await expect(article).toHaveCount(0);
          await expect(page.getByText(privateText, { exact: false })).toHaveCount(0);
          await files.setInputFiles({
            name: "large.json",
            mimeType: "application/json",
            buffer: Buffer.alloc(8 * 1024 * 1024 + 1),
          });
          await expect(page.getByRole("alert")).toContainText("8 MiB");
          await page.getByRole("button", { name: "查看示例" }).click();
          await page.getByRole("button", { name: "清空审阅" }).click();
          await expect(article).toHaveCount(0);
          assert.deepEqual(network, []);
          assert.deepEqual(errors, []);
        } finally {
          await browser.close();
        }
      },
    );
  }
});
