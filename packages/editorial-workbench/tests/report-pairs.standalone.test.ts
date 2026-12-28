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
test("legacy project keys are comparable only within an activity", () => {
  const stages = [
    "tender",
    "contract",
    "patent_application",
    "patent_grant",
    "hiring",
    "supply",
  ];
  const rows = stages.map((stage, i) =>
    report(String(i), { ...tender, stage }),
  );
  const { pairs } = reportPairs(batch(...rows));
  assert.equal(pairs.length, 15);
  assert.deepEqual(
    pairs.filter((p) => p.match).map((p) => [p.left, p.right]),
    [
      ["0", "1"],
      ["2", "3"],
    ],
  );
  for (const p of pairs.filter((p) => !p.match)) {
    assert.equal(p.match, false);
    assert.deepEqual(p.differences, ["activity"]);
  }
});

const patent = {
  type: "patent",
  stage: "patent_application",
  office: "US",
  application: "12/345,678",
};
const vacancy = { type: "hiring", stage: "announcement", notice: "Ref-01" };
const shipment = {
  type: "supply",
  stage: "dispatched",
  program: "P",
  supplier: "X",
  reference: "01",
};
const references = [
  [
    patent,
    "patent_grant",
    "patent_application",
    { office: "GB", application: "12/345,679" },
  ],
  [vacancy, "amendment", "hiring_notice", { notice: "ref-01" }],
  [
    shipment,
    "arrived",
    "supply_reference",
    { program: "p", supplier: "Y", reference: "1" },
  ],
] as const;

test("standalone reference checks preserve stage order and compare source IDs without invented lots", () => {
  for (const [subject, later, scope, changes] of references) {
    const a = report("a", subject);
    const compare = (fields: object) => {
      const b = report("b", { ...subject, stage: later, ...fields }, null);
      const before = reportPairs(batch(b, a));
      const after = reportPairs(batch(a, b), [reversed]);
      assert.deepEqual(after.pairs, before.pairs);
      assert.equal(before.pairs.length, 1);
      return before.pairs[0];
    };
    const found = compare({});
    assert.deepEqual(found, {
      left: "a",
      right: "b",
      scope,
      stages: [subject.stage, later],
      match: true,
      days: null,
      missing: [],
      differences: [],
    });
    for (const [field, value] of Object.entries(changes)) {
      const different = compare({ [field]: value });
      assert.equal(different.match, false);
      assert.deepEqual(different.differences, [field]);
      const unknown = compare({ [field]: null });
      assert.equal(unknown.match, null);
      assert.deepEqual(unknown.missing, [field]);
      for (const invalid of ["", " ", 1, undefined])
        assert.throws(() => compare({ [field]: invalid }));
    }
    for (const invalid of [{ lot: "01" }, { same: true }, { stage: "award" }])
      assert.throws(() => compare(invalid));
  }
});

test("an application is scoped to its office and a delivery to its supplier and program", () => {
  const compare = (a: object, b: object) =>
    reportPairs(batch(report("a", a), report("b", b)), [pair]);
  const missing = compare(
    { ...shipment, supplier: null },
    { ...shipment, program: null, reference: "02" },
  );
  assert.equal(missing.audit.unknown_pairs, 1);
  assert.deepEqual(missing.pairs[0].missing.sort(), ["program", "supplier"]);
  assert.deepEqual(missing.pairs[0].differences, ["reference"]);
  assert.equal(
    compare(patent, { ...patent, application: "12/345678" }).pairs[0].match,
    true,
  );
  const other = { ...patent, office: "GB" };
  assert.equal(
    compare(other, { ...other, application: "12/345678" }).pairs[0].match,
    false,
  );
  const unknownOffice = compare(patent, { ...patent, office: null }).pairs[0];
  assert.deepEqual(unknownOffice.missing, ["office"]);
  assert.deepEqual(unknownOffice.differences, []);
  assert.equal(unknownOffice.match, null);
  for (const notice of ["unknown", "N/A", "-", "?", "Ref\u200b-1"])
    assert.throws(() => compare(vacancy, { ...vacancy, notice }));
  for (const application of [
    "US12345678B2",
    "2024/0123456",
    "12/34,5678",
    "12345678",
  ])
    assert.throws(() => compare(patent, { ...patent, application }));
  assert.throws(() => compare(patent, { ...patent, office: "USA" }));
  const distinct = batch(
    report("a", patent),
    report("b", vacancy),
    report("c", shipment),
    report("d", { ...tender, stage: "hiring" }),
    { ...report("e", vacancy), issuer: "Other" },
    {
      ...report("f", shipment),
      source: "https://example.org/c",
      location: "p2",
    },
  );
  assert.deepEqual(reportPairs(distinct).pairs, []);
  assert.throws(() => reportPairs(distinct, [pair]));
});

const procurement = { ...tender, ocid: "ocds-a12b34-Example-A" };
test("source lot IDs can establish scope even when a later notice omits context", () => {
  const a = report("a", procurement);
  for (const stage of ["no_award", "completion"]) {
    const later = { ...procurement, stage, region: null, project: null };
    for (const [lot, match] of [
      ["01", true],
      ["02", false],
      [null, null],
    ] as const) {
      const b = report("b", { ...later, lot });
      const result = reportPairs(batch(a, b), [pair]);
      const [p] = result.pairs;
      assert.equal(p.scope, "procurement_lot");
      assert.equal(p.match, match);
      assert.deepEqual(p.differences, lot === "02" ? ["lot"] : []);
      assert.deepEqual(p.missing, [
        "region",
        "project",
        ...(lot ? [] : ["lot"]),
      ]);
      assert.deepEqual(result.pairs, reportPairs(batch(b, a)).pairs);
      assert.equal(result.audit.unknown_pairs, Number(lot === null));
    }
    const partial = reportPairs(batch(report("a", tender), report("b", later)))
      .pairs[0];
    assert.equal(partial.match, null);
    assert.deepEqual(partial.missing, ["region", "project", "ocid"]);
  }
});
test("without an OCID every part of the fallback key is required", () => {
  for (const field of ["project", "region", "lot"]) {
    const missing = { ...tender, [field]: null, stage: "completion" };
    for (const other of [missing, tender, { ...tender, lot: "02" }]) {
      for (const [a, b] of [
        [missing, other],
        [other, missing],
      ]) {
        const result = reportPairs(batch(report("a", a), report("b", b)), [
          pair,
        ]);
        assert.equal(result.pairs[0].match, null);
        assert.deepEqual(result.pairs[0].missing, [field]);
        assert.equal(result.audit.unknown_pairs, 1);
      }
    }
  }
});
test("explicit null context is limited to procurement mentions", () => {
  const check = (subject: object) =>
    reportPairs(batch(report("a", tender), report("b", subject)));
  for (const field of ["project", "region"]) {
    for (const value of [undefined, "  "])
      assert.throws(() => check({ ...procurement, [field]: value }));
    for (const stage of [
      "supply",
      "patent_application",
      "patent_grant",
      "hiring",
    ])
      assert.throws(() => check({ ...tender, stage, [field]: null }));
  }
});
test("a later contract can share a procurement lot despite a new reference and delivery area", () => {
  const a = {
    ...report("a", { ...procurement, stage: "contract" }),
    location: "framework contract 1, lot 01",
  };
  const b = {
    ...report("b", {
      ...procurement,
      stage: "contract",
      project: "RFQ 10-ORDER-3",
      region: "NW,NE",
    }),
    location: "contract 3, lot 01",
  };
  const result = reportPairs(batch(b, a), [pair]);
  assert.deepEqual(result.pairs, reportPairs(batch(a, b), [reversed]).pairs);
  assert.equal(result.audit.true_merges, 1);
  assert.equal(result.mentions, 2);
  assert.deepEqual(result.pairs[0], {
    left: "a",
    right: "b",
    scope: "procurement_lot",
    match: true,
    differences: ["region", "project"],
    missing: [],
    days: null,
  });
  assert.doesNotMatch(JSON.stringify(result), /ocds-|ORDER-3|contract 3/);
});
test("published process and lot identifiers are exact and cannot stand in for each other", () => {
  const check = (a: object, b: object) =>
    reportPairs(batch(report("a", a), report("b", b)), [pair]);
  for (const [fields, field] of [
    [{ ocid: "ocds-a12b34-example-A" }, "ocid"],
    [{ ocid: "ocds-a12b35-Example-A" }, "ocid"],
    [{ lot: "1" }, "lot"],
    [{ lot: "０１" }, "lot"],
  ] as const) {
    const result = check(procurement, { ...procurement, ...fields });
    assert.equal(result.pairs[0].match, false);
    assert.deepEqual(result.pairs[0].differences, [field]);
    assert.equal(result.audit.missed_merges, 1);
  }
  for (const [subject, field] of [
    [tender, "ocid"],
    [{ ...procurement, lot: null }, "lot"],
  ] as const) {
    for (const result of [
      check(subject, procurement),
      check(procurement, subject),
    ]) {
      assert.equal(result.pairs[0].match, null);
      assert.deepEqual(result.pairs[0].missing, [field]);
      assert.equal(result.audit.unknown_pairs, 1);
    }
  }
  const legacy = check(tender, { ...tender, lot: "０１" });
  assert.equal(legacy.pairs[0].match, true);
  assert.ok(!("scope" in legacy.pairs[0]));
});
test("reject malformed procurement identifiers and keep them out of non-procurement records", () => {
  const parse = (fields: object) =>
    reportPairs(batch(report("a", procurement), report("b", fields)));
  for (const ocid of [
    "RFQ-10",
    "ocds-abc-x",
    "ocds-A12b34-x",
    "ocds-a12b34-",
    "ocds-a12b34-with space",
    "ocds-a12b34-null\u0000",
    "ocds-a12b34-" + "x".repeat(240),
  ])
    assert.throws(() => parse({ ...tender, ocid }));
  for (const stage of ["supply", "patent_grant", "hiring"])
    assert.throws(() => parse({ ...procurement, stage }));
  assert.throws(() => parse({ ...financing, ocid: procurement.ocid }));
  assert.deepEqual(
    reportPairs(
      batch(report("a", procurement), {
        ...report("b", procurement),
        issuer: "Other",
      }),
    ).pairs,
    [],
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
