import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { appendClaims, queryClaims } from "../backend/company-events.ts";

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

test("CLI persists snapshots across runs and keeps errors private", (t) => {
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
