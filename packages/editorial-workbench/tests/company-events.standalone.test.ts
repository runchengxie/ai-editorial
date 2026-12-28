import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  appendClaims,
  exportHistory,
  exportReview,
  queryClaims,
} from "../backend/company-events.ts";
import { parseReview, visibleClaims } from "../web/review-data.ts";
import { exampleClaims, exampleReview } from "../web/review-example.ts";
import { maxReviewRows } from "../shared/claims.ts";

const first = "2026-03-01T10:00:00+08:00";
const later = "2026-03-02T02:00:00Z";
const proof = {
  fields: ["issuer", "product", "kind", "unit", "assertion", "event"],
  stance: "support",
  medium: "original",
  source: "filing-01",
  location: "p.2 row 3",
  excerpt: "A delivered ten X units in February.",
  quote: "ten X units",
  published: "2026-03-01T01:00:00Z",
  publication_precision: "timestamp",
  first_seen: first,
};
const row = {
  id: "a-x-1",
  version: 1,
  issuer: "A",
  product: "X",
  unit: "units",
  kind: "delivery",
  assertion: "Ten units delivered",
  effective: first,
  event: { start: "2026-02-01", end: "2026-02-28", precision: "month" },
  note: "Original release",
  evidence: [proof],
};
const counter = {
  ...proof,
  fields: ["assertion"],
  stance: "refute",
  source: "customer",
  excerpt: "No units arrived.",
  quote: "No units",
  first_seen: later,
};
const correction = {
  ...row,
  version: 2,
  note: "Customer disputes delivery",
  evidence: [proof, counter],
};
const packet = (...claims: unknown[]) => ({
  schema: "company-events.v1",
  claims,
});

test("the fictional preview uses an actual export and keeps incomplete records out of replay", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  appendClaims(db, packet(...exampleClaims));
  assert.deepEqual(exportReview(db), exampleReview);
  const example = await parseReview(exampleReview);
  assert.equal(visibleClaims(example.versions, {}).length, 2);
  assert.equal(visibleClaims(example.versions, { asOf: first }).length, 1);
});

test("local review matches the ledger cutoffs, filters after corrections and checks the full export", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  appendClaims(
    db,
    packet(
      row,
      { ...correction, issuer: "B", kind: "correction" },
      { ...row, id: "undated", evidence: [{ ...proof, first_seen: null }] },
    ),
  );
  const snapshot = exportReview(db);
  const history = exportHistory(db);
  assert.equal(snapshot.history_sha256, history.manifest.sha256);
  const parsed = await parseReview(snapshot);
  assert.deepEqual(
    parsed.versions.map((v) => v.sha256),
    history.results.map((v) => v.sha256),
  );
  for (const asOf of [undefined, "2026-03-01T01:59:59Z", first, later]) {
    const visible = visibleClaims(parsed.versions, { asOf });
    const expected = queryClaims(db, { asOf }).results;
    assert.deepEqual(
      visible.map(({ current }) => current.sha256).sort(),
      expected.map((v) => v.sha256).sort(),
    );
  }
  const before = visibleClaims(parsed.versions, { asOf: first })[0]!;
  assert.equal(before.versions.length, 1);
  assert.deepEqual(before.current.disputed_fields, []);
  assert.equal(
    visibleClaims(parsed.versions, { asOf: first, query: "customer" }).length,
    0,
  );
  assert.equal(
    visibleClaims(parsed.versions, { asOf: later, issuer: "A" }).length,
    0,
  );
  assert.equal(
    visibleClaims(parsed.versions, { asOf: later, query: row.note }).length,
    0,
  );
  const [now] = visibleClaims(parsed.versions, {
    asOf: later,
    query: "NO  UNITS",
  });
  assert.deepEqual(now!.current.disputed_fields, ["assertion"]);
  assert.equal(now!.versions.length, 2);
  assert.throws(() =>
    visibleClaims(parsed.versions, { asOf: "2026-02-30T00:00:00Z" }),
  );
  for (const bad of [
    history,
    packet(row),
    queryClaims(db),
    { ...snapshot, claims: snapshot.claims.slice(1) },
    { ...snapshot, claims: snapshot.claims.slice(0, 1) },
    { ...snapshot, claims: [...snapshot.claims].reverse() },
    {
      ...snapshot,
      claims: [{ ...row, note: "altered" }, ...snapshot.claims.slice(1)],
    },
  ])
    await assert.rejects(parseReview(bad));
});

test("review limits never truncate the research export", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const rows = Array.from({ length: maxReviewRows + 1 }, (_, i) => ({
    ...row,
    id: "count-" + i,
  }));
  for (let i = 0; i < rows.length; i += 500)
    appendClaims(db, packet(...rows.slice(i, i + 500)));
  assert.throws(() => exportReview(db), /oversized/);
  assert.equal(exportHistory(db).results.length, rows.length);
  await assert.rejects(parseReview({ ...exampleReview, claims: rows }));
  const large = new DatabaseSync(":memory:");
  t.after(() => large.close());
  const multiByte = "数".repeat(20000);
  appendClaims(
    large,
    packet(...rows.slice(0, 150).map((r) => ({ ...r, note: multiByte }))),
  );
  assert.throws(() => exportReview(large), /oversized/);
  assert.equal(exportHistory(large).results.length, 150);
});

test("replay gates the entire version on all sources and effective time", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  appendClaims(db, packet(row));
  const before = queryClaims(db, { asOf: first });
  assert.equal(before.results.length, 1);
  assert.equal(
    queryClaims(db, { asOf: "2026-03-01T01:59:59Z" }).results.length,
    0,
  );
  appendClaims(db, packet(correction));
  assert.deepEqual(queryClaims(db, { asOf: first }), before);
  assert.equal(
    queryClaims(db, { asOf: first, query: "arrived" }).results.length,
    0,
  );
  const [current] = queryClaims(db, {
    asOf: later,
    issuer: "A",
    query: "ＡＲＲＩＶＥＤ",
  }).results;
  assert.deepEqual(current.disputed_fields, ["assertion"]);
  assert.equal(current.id, row.id);
  assert.notEqual(current.sha256, before.results[0].sha256);
  assert.equal(current.available, "2026-03-02T02:00:00.000Z");
  const third = {
    ...row,
    version: 3,
    kind: "sample",
    effective: "2026-03-03T02:00:00Z",
    note: "Corrected stage",
    assertion: "Ten samples delivered",
    evidence: [
      { ...proof, excerpt: "A delivered ten X units as samples in February." },
    ],
  };
  appendClaims(db, packet(third));
  assert.equal(queryClaims(db, { asOf: later }).results[0].version, 2);
  assert.equal(queryClaims(db, { kind: "delivery" }).results.length, 0);
  assert.equal(
    queryClaims(db, { history: true, id: row.id }).results.length,
    3,
  );
  assert.equal(
    queryClaims(db, { history: true, asOf: later }).results.length,
    2,
  );
});

test("idempotent imports, stable ordering and atomic rejection of colliding or skipped versions", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  assert.deepEqual(appendClaims(db, packet(row, correction)), {
    inserted: 2,
    duplicates: 0,
  });
  assert.deepEqual(
    appendClaims(
      db,
      packet(row, { ...correction, evidence: [counter, proof, proof] }),
    ),
    { inserted: 0, duplicates: 2 },
  );
  assert.throws(() =>
    appendClaims(
      db,
      packet({ ...row, id: "other" }, { ...row, note: "changed" }),
    ),
  );
  assert.throws(() => appendClaims(db, packet({ ...row, version: 4 })));
  assert.throws(() => appendClaims(db, packet({ ...row, version: 3 })));
  assert.equal(queryClaims(db).results.length, 1);
});

test("unknown availability stays readable but never enters a historical sample", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  appendClaims(
    db,
    packet(
      { ...row, effective: null },
      { ...row, id: "b", evidence: [{ ...proof, first_seen: null }] },
      {
        ...row,
        id: "c",
        evidence: [
          { ...proof, published: null, publication_precision: "unknown" },
        ],
      },
    ),
  );
  assert.equal(queryClaims(db).results.length, 3);
  assert.equal(
    queryClaims(db, { asOf: later, history: true }).results.length,
    0,
  );
  assert.throws(() => queryClaims(db, { asOf: "2026-03-01" }));
  for (const change of [
    { quote: "invented" },
    { fields: ["issuer"] },
    { first_seen: "2026-01-01T00:00:00Z" },
    { published: "2026-02-30T00:00:00Z" },
  ]) {
    assert.throws(() =>
      appendClaims(
        db,
        packet({ ...row, id: "bad", evidence: [{ ...proof, ...change }] }),
      ),
    );
  }
});

function temporaryLedger(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "company-events-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const file = join(dir, "batch.json");
  const store = join(dir, "events.sqlite");
  const run = (...args: string[]) =>
    spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL("../scripts/company-events.ts", import.meta.url)),
        "--store",
        store,
        ...args,
      ],
      { encoding: "utf8" },
    );
  return { dir, file, store, run };
}

test("CLI persists snapshots across runs and keeps errors private", (t) => {
  const { dir, file, store, run } = temporaryLedger(t);
  assert.notEqual(run().status, 0);
  assert.equal(existsSync(store), false);
  writeFileSync(file, JSON.stringify(packet(row, correction)));
  assert.equal(JSON.parse(run("--import", file).stdout).inserted, 2);
  assert.equal(JSON.parse(run("--import", file).stdout).duplicates, 2);
  assert.equal(JSON.parse(run("--as-of", first).stdout).results[0].version, 1);
  writeFileSync(
    file,
    JSON.stringify(packet({ ...row, issuer: "secret issuer" })),
  );
  const failed = run("--import", file);
  assert.notEqual(failed.status, 0);
  assert.equal(
    failed.stderr.includes(dir) || failed.stderr.includes("secret issuer"),
    false,
  );
  assert.equal(JSON.parse(run("--id", row.id).stdout).results[0].version, 2);
});

test("research history is complete, private and cannot be combined with queries", (t) => {
  const { file, store, run } = temporaryLedger(t);
  const other = {
    ...row,
    id: "b",
    evidence: [{ ...proof, source_sha256: "c".repeat(64), first_seen: null }],
  };
  writeFileSync(file, JSON.stringify(packet(other, row, correction)));
  assert.equal(run("--import", file).status, 0);
  const partial = JSON.parse(run("--history", "--query", row.note).stdout);
  assert.equal(partial.schema, "company-events.result.v1");
  assert.deepEqual(
    partial.results.map((r: typeof row) => r.version),
    [1, 1],
  );
  const full = run("--export-history");
  assert.equal(full.status, 0, full.stderr);
  const history = JSON.parse(full.stdout);
  assert.equal(history.schema, "company-events.history.v1");
  assert.equal(history.scope, "all_versions");
  assert.equal(history.as_of, null);
  assert.deepEqual(history.manifest, {
    row_count: 3,
    heads: [
      [row.id, 2],
      ["b", 1],
    ],
    sha256: createHash("sha256")
      .update(JSON.stringify(history.results))
      .digest("hex"),
  });
  assert.deepEqual(
    history.results.map((r: typeof row) => [r.id, r.version]),
    [
      [row.id, 1],
      [row.id, 2],
      ["b", 1],
    ],
  );
  const [original, revised, missing] = history.results;
  for (const item of history.results) {
    assert.deepEqual(Object.keys(item), [
      "available",
      "disputed_fields",
      "effective",
      "evidence",
      "id",
      "issuer",
      "sha256",
      "version",
    ]);
    for (const e of item.evidence)
      assert.deepEqual(Object.keys(e), [
        "first_seen",
        "publication_precision",
        "published",
        "source_sha256",
      ]);
  }
  assert.equal(original.sha256, partial.results[0].sha256);
  assert.deepEqual(revised.disputed_fields, ["assertion"]);
  assert.equal(revised.available, "2026-03-02T02:00:00.000Z");
  assert.equal(missing.available, null);
  assert.deepEqual(missing.evidence, [
    {
      first_seen: null,
      publication_precision: "timestamp",
      published: proof.published,
      source_sha256: "c".repeat(64),
    },
  ]);
  for (const value of [
    row.note,
    row.assertion,
    proof.source,
    proof.location,
    counter.excerpt,
    proof.quote,
  ])
    assert.equal(full.stdout.includes(value), false);
  assert.equal(run("--export-history").stdout, full.stdout);
  const review = run("--export-review");
  assert.equal(review.status, 0, review.stderr);
  const local = JSON.parse(review.stdout);
  assert.equal(local.schema, "company-events.review.v1");
  assert.equal(local.history_sha256, history.manifest.sha256);
  assert.equal(local.claims[1].note, correction.note);
  assert.equal(local.claims.length, 3);
  assert.notEqual(run("--export-review", "--export-history").status, 0);
  for (const opts of [
    ["--id", row.id],
    ["--issuer", "A"],
    ["--kind", row.kind],
    ["--query", row.note],
    ["--as-of", first],
    ["--history"],
    ["--import", file],
  ]) {
    const bad = run("--export-history", ...opts);
    assert.notEqual(bad.status, 0);
    assert.equal(bad.stdout, "");
    const mixed = run("--export-review", ...opts);
    assert.notEqual(mixed.status, 0);
    assert.equal(mixed.stdout, "");
  }
  const db = new DatabaseSync(store);
  db.exec("DELETE FROM company_events_v1 WHERE version=1");
  db.close();
  assert.notEqual(run("--export-history").status, 0);
  assert.notEqual(run("--export-review").status, 0);
});

test("a shared issuer and product do not merge distinct disclosure stages", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const kinds = [
    "production_statement",
    "sample_shipping",
    "production_system_shipping",
  ];
  const claims = kinds.map((kind, i) => {
    const assertion = [
      "A produces X",
      "A sent X samples",
      "A shipped X systems",
    ][i];
    return {
      ...row,
      id: "stage-" + i,
      kind,
      assertion,
      unit: null,
      event: null,
      evidence: [
        {
          ...proof,
          fields: ["issuer", "product", "kind", "assertion"],
          medium: "summary",
          source: "release-" + i,
          excerpt: assertion,
          quote: assertion,
        },
      ],
    };
  });
  appendClaims(db, packet(...claims));
  const { results } = queryClaims(db, { issuer: "A", query: "X", asOf: first });
  assert.deepEqual(
    results.map((r) => r.kind),
    kinds,
  );
  assert.equal(new Set(results.map((r) => r.id)).size, 3);
});
