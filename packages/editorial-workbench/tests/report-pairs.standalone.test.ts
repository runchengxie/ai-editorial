import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";
import { reportPairs } from "../backend/report-pairs.ts";
import { diligence } from "../backend/disclosures.ts";

const tender = {
  type: "project",
  project: "RFQ 10",
  lot: "01",
  region: "NW",
  stage: "award",
};
const financing = {
  type: "funding",
  currency: "USD",
  amount: "9007199254740993.00",
  qualifier: "exact",
  round: "B",
};
const report = (
  id: string,
  subject: object,
  day: string | null = "2026-01-01",
) => ({
  id,
  issuer: "Buyer",
  source: "https://example.org/" + id,
  location: "p1",
  day,
  subject,
});
const batch = (...reports: unknown[]) => ({
  schema: "diligence-reports.v1",
  observed: "2026-10-12T10:00:00Z",
  reports,
});
const pair = { left: "a", right: "b", same: true };
const reversed = { left: "b", right: "a", same: false };

test("audit never weights one pair twice or compares a record to itself", () => {
  for (const labels of [
    [pair, pair],
    [pair, reversed],
    [{ ...pair, right: "a" }],
  ]) {
    assert.throws(() => diligence([], labels));
    assert.throws(() =>
      reportPairs(batch(report("a", tender), report("b", tender)), labels),
    );
  }
});
test("compare all cross-document lots without using stage or the labels as predictors", () => {
  const a = report("a", tender);
  const b = report("b", {
    ...tender,
    project: " rfq   10 ",
    stage: "contract",
  });
  const c = {
    ...report("c", { ...tender, lot: "1" }),
    source: a.source,
    location: "p2",
  };
  const d = {
    ...report("d", { ...tender, lot: null }),
    source: a.source,
    location: "summary",
  };
  const data = batch(a, b, c, d);
  const predicted = reportPairs(data);
  const result = reportPairs(data, [
    reversed,
    { left: "b", right: "c", same: true },
    { left: "b", right: "d", same: null },
  ]);
  assert.deepEqual(result.pairs, predicted.pairs);
  assert.deepEqual(
    result.pairs.map((p) => p.match),
    [true, false, null],
  );
  assert.equal(result.audit.unlabelled, 1);
  assert.equal(result.audit.false_merges, 1);
  assert.equal(result.audit.missed_merges, 1);
  assert.equal(result.audit.checked, 2);
  assert.equal(result.audit.unknown_pairs, 0);
  assert.equal(predicted.audit.unlabelled, 3);
  assert.deepEqual(reportPairs(batch(d, c, b, a)), predicted);
  assert.throws(() =>
    reportPairs(data, [{ left: "a", right: "c", same: false }]),
  );
  assert.throws(() =>
    reportPairs(data, [{ left: "a", right: "missing", same: false }]),
  );
});
test("funding reports retain missing fields, qualified amounts and competing terms", () => {
  const a = report("a", financing);
  const compare = (fields: object, day: string | null = "2026-02-01") =>
    reportPairs(batch(a, report("b", { ...financing, ...fields }, day)), [
      pair,
    ]);
  const matched = compare({ amount: "9007199254740993", round: null });
  assert.equal(matched.pairs[0].match, true);
  assert.deepEqual(matched.pairs[0].missing, ["round"]);
  assert.equal(matched.audit.true_merges, 1);
  assert.equal(compare({ amount: "9007199254740992" }).pairs[0].match, null);
  assert.equal(compare({ round: "C" }).pairs[0].match, null);
  assert.equal(
    compare({ amount: "9007199254740992" }, "2026-02-02").pairs[0].match,
    false,
  );
  assert.equal(compare({ round: "C" }, "2026-02-02").pairs[0].match, false);
  assert.equal(compare({}, "2026-02-02").pairs[0].match, null);
  for (const change of [
    { currency: "GBP" },
    { currency: null },
    { amount: null, qualifier: null },
    { qualifier: "over" },
    { qualifier: "approximate" },
  ]) {
    const trial = compare(change);
    assert.equal(trial.audit.unknown_pairs, 1);
    assert.equal(trial.audit.checked, 0);
  }
  assert.deepEqual(
    compare({ currency: "GBP", round: "C", amount: "10" }).pairs[0].differences,
    ["currency", "amount", "round"],
  );
  assert.equal(compare({}, null).pairs[0].match, null);
  const zero = { ...financing, amount: "0.00" };
  assert.equal(
    reportPairs(batch(report("a", zero), report("b", zero))).pairs[0].match,
    null,
  );
  assert.throws(() => compare({ deal: "leaked-label" }));
  assert.throws(() => compare({ amount: null }));
  assert.throws(() => compare({ qualifier: null }));
});
test("reject duplicated locations, reused IDs and conflicting source days; never compare unrelated issuers or types", () => {
  const a = report("a", tender);
  const b = report("b", tender);
  const c = report("c", financing);
  for (const row of [
    a,
    { ...a, id: "b" },
    { ...b, id: "a" },
    { ...b, day: "2027-01-01" },
    { ...b, day: "2025-01-01", source: a.source, location: "p2" },
  ]) {
    assert.throws(() => reportPairs(batch(a, row)));
  }
  const different = batch(a, { ...b, issuer: "Other" }, c);
  assert.deepEqual(reportPairs(different).pairs, []);
  assert.throws(() => reportPairs(different, [pair]));
});

test("local CLI separates pairing from filing search and historical replay", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "rd-reports-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const reports = join(folder, "reports.json"),
    pairs = join(folder, "pairs.json");
  const script = fileURLToPath(
    new URL("../scripts/disclosures.ts", import.meta.url),
  );
  writeFileSync(
    reports,
    JSON.stringify(batch(report("a", financing), report("b", financing))),
  );
  writeFileSync(pairs, JSON.stringify([pair]));
  const run = (...extra: string[]) =>
    spawnSync(process.execPath, [script, "--reports", reports, ...extra], {
      encoding: "utf8",
    });
  const response = run("--pairs", pairs);
  assert.equal(response.status, 0);
  assert.equal(JSON.parse(response.stdout).audit.true_merges, 1);
  assert.doesNotMatch(response.stdout, /example\.org/);
  for (const option of ["--as-of", "--catalog", "--store", "--issuer"]) {
    const failure = run(option, "private");
    assert.notEqual(failure.status, 0);
    assert.doesNotMatch(failure.stderr, /private|reports\.json/);
  }
});
