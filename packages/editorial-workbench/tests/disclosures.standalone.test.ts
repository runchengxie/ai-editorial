import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { appendClaims, queryClaims } from "../backend/company-events.ts";
import { attention, disclosures, diligence } from "../backend/disclosures.ts";
import { timeline, projection } from "../backend/company-review.ts";

const seen = "2026-01-02T00:00:00.000Z",
  later = "2026-01-03T00:00:00.000Z";
const entity = {
  market: "SSE",
  issuer: "A",
  code: "001",
  from: "2020-01-01",
  to: null,
  aliases: ["Acme"],
  parent: "P",
  seen,
};
const filing = {
  market: "SSE",
  issuer: "A",
  code: "001",
  id: "a",
  day: "2026-01-02",
  form: "notice",
  title: "trial",
  url: "https://example.org/a",
  published: seen,
  seen,
  attachments: [],
  claims: ["one"],
  subject: null,
  amends: null,
  body_sha256: null,
};
const catalog = {
  schema: "disclosures.v1",
  entities: [entity],
  filings: [filing],
};

test("dated aliases, namesakes, subsidiaries, amendments and SEC identifiers", () => {
  const b = { ...entity, issuer: "B", code: "002", parent: null };
  const data = {
    ...catalog,
    entities: [
      { ...entity, to: "2026-01-02" },
      { ...entity, aliases: ["New"], from: "2026-01-03", seen: later },
      b,
    ],
    filings: [
      filing,
      filing,
      { ...filing, issuer: "B", id: "b", code: "002" },
      { ...filing, id: "c", seen: later, day: "2026-01-03", amends: "a" },
    ],
  };
  assert.equal(disclosures(data, { name: "acme" }).length, 2);
  assert.equal(disclosures(data, { parent: "P", asOf: seen }).length, 1);
  assert.equal(disclosures(data, { name: "New" })[0].amendment, "linked");
  assert.equal(
    disclosures(data, { from: "2026-01-03", code: "001" })[0].body,
    "missing",
  );
  for (const market of ["SZSE", "BSE", "SEC"]) {
    const id = market === "SEC" ? "0000000001-26-000001" : "x";
    const local = {
      ...catalog,
      entities: [{ ...entity, market }],
      filings: [{ ...filing, market, id }],
    };
    assert.equal(disclosures(local, { market })[0].identity?.issuer, "A");
  }
  assert.throws(() =>
    disclosures({ ...catalog, filings: [{ ...filing, market: "SEC" }] }),
  );
  assert.equal(
    disclosures(
      { ...catalog, filings: [{ ...filing, published: null }] },
      { asOf: later },
    ).length,
    0,
  );
});

test("lot boundaries, stages and field conflicts across financing reports", () => {
  const project = {
    type: "project",
    region: "west",
    project: "job",
    lot: "1",
    stage: "tender",
  };
  const funding = {
    type: "funding",
    deal: "D",
    currency: "USD",
    amount: "10",
    round: "A",
  };
  const subjects = [
    ...[
      "tender",
      "candidate",
      "award",
      "contract",
      "acceptance",
      "termination",
    ].map((stage) => ({ ...project, stage })),
    { ...project, lot: "2" },
    { ...project, lot: null },
    funding,
    { ...funding, amount: "12", currency: "CNY", round: null },
  ];
  const { groups, unknown } = diligence(
    disclosures({
      ...catalog,
      filings: subjects.map((subject, i) => ({
        ...filing,
        id: String(i),
        subject,
      })),
    }),
  );
  assert.deepEqual(unknown, ["7"]);
  assert.deepEqual(
    groups.map((g) => g.reports.length),
    [6, 1, 2],
  );
  assert.deepEqual(groups[2].conflicts, ["currency", "amount"]);
  assert.deepEqual(groups[2].missing, ["round"]);
});

const proof = {
  fields: ["issuer", "kind", "assertion", "product"],
  source: filing.url,
  location: "p2",
  excerpt: "Private excerpt",
  quote: "excerpt",
  medium: "original",
  stance: "support",
  published: seen,
  first_seen: seen,
  publication_precision: "timestamp",
};
const claim = {
  id: "one",
  issuer: "A",
  product: "Device",
  kind: "sample",
  unit: null,
  event: null,
  note: "internal",
  assertion: "Trial",
  version: 1,
  effective: seen,
  evidence: [proof],
};
const batch = { schema: "company-events.v1", claims: [claim] };
const post = {
  platform: "rss",
  version: 1,
  source: filing.url,
  origin: null,
  first_seen: seen,
  published: seen,
  deleted: false,
};
const social = { schema: "social-snapshots.v1", records: [post], outages: [] };
test("ten copies add attention only, later disputes do not rewrite history", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  appendClaims(db, batch);
  const a = timeline(db, catalog, social, "A", seen).events[0];
  const repeats = {
    ...social,
    records: [
      post,
      ...Array.from({ length: 10 }, (_, i) => ({
        ...post,
        source: filing.url + i,
        origin: filing.url,
      })),
    ],
  };
  const b = timeline(db, catalog, repeats, "A", seen).events[0];
  assert.equal(b.mentions, 11);
  assert.equal(a.independent_sources, 1);
  assert.equal(b.independent_sources, 1);
  assert.ok(b.questions.includes("missing_body:a"));
  const counter = {
    ...proof,
    stance: "refute",
    fields: ["assertion"],
    first_seen: later,
    source: "customer",
  };
  appendClaims(db, {
    ...batch,
    claims: [
      { ...claim, version: 2, effective: later, evidence: [proof, counter] },
    ],
  });
  assert.deepEqual(timeline(db, catalog, repeats, "A", seen).events[0], b);
  assert.equal(
    timeline(db, catalog, repeats, "A", later).events[0].status,
    "disputed",
  );
});
test("review is bound to current claim digest, original and freshness", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  appendClaims(db, batch);
  const item = {
    id: "one",
    sha256: queryClaims(db).results[0].sha256,
    source: filing.url,
    en: "Trial",
    "zh-CN": "试用",
  };
  const review = {
    schema: "event-review.v1",
    approved: true,
    as_of: seen,
    items: [item],
  };
  const output = projection(db, review, new Date(seen));
  assert.doesNotMatch(JSON.stringify(output), /internal|excerpt|sha256|one/);
  assert.throws(() =>
    projection(db, { ...review, approved: false }, new Date(seen)),
  );
  assert.throws(() =>
    projection(
      db,
      { ...review, items: [{ ...item, note: "private" }] },
      new Date(seen),
    ),
  );
  assert.throws(() => projection(db, review, new Date("2026-01-04")));
  appendClaims(db, {
    ...batch,
    claims: [{ ...claim, version: 2, effective: later }],
  });
  assert.throws(() => projection(db, review, new Date(later)));
});

test("pair audit reports errors separately from unresolved records", () => {
  const rows = disclosures({
    ...catalog,
    filings: ["a", "a", "b", null].map((lot, i) => ({
      ...filing,
      id: String(i),
      subject: {
        type: "project",
        region: "west",
        project: "P",
        lot,
        stage: "award",
      },
    })),
  });
  const result = diligence(rows, [
    { left: "0", right: "1", same: false },
    { left: "0", right: "2", same: true },
    { left: "0", right: "3", same: true },
  ]);
  assert.deepEqual(result.audit, {
    false_merges: 1,
    missed_merges: 1,
    unknown_pairs: 1,
    checked: 2,
  });
});

test("evidence counts survive absent social originals, chains and deletions", () => {
  const copies = Array.from({ length: 10 }, (_, i) => ({
    ...post,
    source: "copy" + i,
    origin: i ? "copy" + (i - 1) : filing.url,
  }));
  const initial = attention({ ...social, records: [] }, [filing.url], seen);
  assert.equal(initial.independent_sources, 1);
  assert.equal(initial.mentions, 0);
  const many = attention({ ...social, records: copies }, [filing.url], seen);
  assert.equal(many.independent_sources, initial.independent_sources);
  assert.equal(many.mentions, 10);
  const removed = {
    ...post,
    deleted: true,
    version: 2,
    first_seen: later,
    published: null,
  };
  const history = { ...social, records: [post, ...copies, removed] };
  const evidence = [filing.url, "copy9", "other"];
  assert.equal(attention(history, evidence, seen).independent_sources, 2);
  assert.equal(attention(history, evidence, later).independent_sources, 2);
  assert.equal(attention(history, evidence, later).mentions, 10);
  const cycle = [
    { ...post, source: "a", origin: "b" },
    { ...post, source: "b", origin: "a" },
  ];
  assert.equal(
    attention({ ...social, records: cycle }, ["a", "b"], seen)
      .independent_sources,
    0,
  );
});
