import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";
import { sourceAccessPaused } from "@aihot/backend/lib/source-access";

function scratch(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "shared-source-"));
  t.after(() => rmSync(dir, { recursive: true }));
  return dir;
}

function readers(t: TestContext, dir = scratch(t)) {
  return async (origin: string, method = "listing", code = 200, timeout = 12_000) => {
    const { stdout } = await promisify(execFile)(process.execPath,
      [join(import.meta.dirname, "source-budget-worker.ts"), origin, method, String(code), String(timeout)],
      { env: { ...process.env, AIHOT_DATA_DIR: dir }, timeout: 20_000 });
    return JSON.parse(stdout) as { start: number; end: number; status: number | string };
  };
}

const github = "https://api.github.com", arxiv = "https://export.arxiv.org";
test("independent arXiv readers wait three seconds from the end of the previous response", async t => {
  const read = readers(t);
  const results = await Promise.all([read(arxiv), read("https://rss.arxiv.org", "media")]);
  results.sort((a, b) => a.start - b.start);
  assert.deepEqual(results.map(r => r.status), [200, 200]);
  const gap = results[1]!.start - results[0]!.end;
  assert.ok(gap >= 3000, `gap ${gap} ms`);
});

test("an existing lock times out without sending, and damaged state cannot silently reset the budget", async t => {
  const dir = scratch(t);
  const read = readers(t, dir);
  const root = join(dir, "source-budgets");
  mkdirSync(join(root, "arxiv.lock"), { recursive: true });
  assert.deepEqual(await read(arxiv, "listing", 200, 30), { start: 0, status: "timeout" });
  const file = join(root, "github.json");
  writeFileSync(file, '{"until":-1}');
  await assert.rejects(read(github), /Invalid source budget/);
  assert.equal(readFileSync(file, "utf8"), '{"until":-1}');
  assert.equal((await read("https://example.org")).status, 200);
});

test("a GitHub rejection survives process exit, including for guarded images and DNS aliases", async t => {
  const read = readers(t);
  assert.equal((await read(github, "listing", 429)).status, 429);
  for (const origin of [github, github + ".", "http://api.github.com"]) {
    assert.deepEqual(await read(origin, "media"), { start: 0, status: "cooldown" });
  }
  assert.deepEqual(await read(github), { start: 0, status: "cooldown" });
  assert.equal((await read("https://api.github.com.example.org")).status, 200);
});

test("a renderer outside the local queue cannot request a shared API", () => {
  for (const origin of [github, github + ".", arxiv]) {
    assert.ok(sourceAccessPaused(new URL(origin), true));
    assert.ok(sourceAccessPaused(new URL("https://r.jina.ai/" + origin + "/data")));
    assert.equal(sourceAccessPaused(new URL(origin)), false);
  }
});
