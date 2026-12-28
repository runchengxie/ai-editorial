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

test("one filing retains dated security links without duplicating evidence", () => {
  const other = { ...entity, code: "002", aliases: ["Another"], parent: "Q" };
  const first = {
    ...filing,
    subject: {
      type: "project",
      region: "east",
      project: "one",
      lot: "1",
      stage: "award",
    },
  };
  const second = { ...first, code: "002", seen: later };
  const data = {
    ...catalog,
    entities: [entity, other],
    filings: [second, first, first],
  };
  const rows = disclosures(data);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows, disclosures({ ...data, filings: [first, second] }));
  assert.deepEqual(
    rows[0].securities.map((s) => [s.code, s.seen]),
    [
      ["001", seen],
      ["002", later],
    ],
  );
  assert.deepEqual(
    diligence(rows).groups[0].reports.map((r) => r.id),
    ["a"],
  );
  assert.equal(disclosures(data, { code: "001" })[0].id, "a");
  const [found] = disclosures(data, { code: "002", name: "another" });
  assert.equal(found.id, "a");
  assert.equal(found.code, "002");
  assert.equal(found.seen, later);
  assert.equal(found.identity?.parent, "Q");
  assert.equal(disclosures(data, { code: "001", name: "another" }).length, 0);
  assert.equal(disclosures(data, { name: "acme", parent: "Q" }).length, 0);
  assert.equal(disclosures(data, { asOf: seen, code: "002" }).length, 0);
  assert.deepEqual(
    disclosures(data, { asOf: seen })[0].securities.map((s) => s.code),
    ["001"],
  );
  const ambiguous = {
    ...data,
    entities: [entity, other, { ...other, issuer: "B" }],
  };
  for (const entities of [[entity], ambiguous.entities]) {
    const unresolved = disclosures({ ...data, entities });
    assert.equal(unresolved[0].securities[1].identity, null);
    assert.deepEqual(diligence(unresolved).unknown, ["a"]);
  }
  for (const change of [
    { issuer: "B" },
    { market: "BSE" },
    { day: "2026-01-01" },
    { title: "replaced" },
    { claims: [] },
    { amends: "b" },
    { body_sha256: "e".repeat(64) },
    { url: "https://example.org/other" },
    { subject: null },
  ])
    assert.throws(
      () =>
        disclosures({ ...data, filings: [first, { ...second, ...change }] }),
      /reused filing id/,
    );
  const sec = { ...filing, id: "0000000001-26-000001", market: "SEC" };
  assert.throws(
    () => disclosures({ ...catalog, filings: [sec, { ...sec, code: "002" }] }),
    /reused filing id/,
  );
});

test("index receipts belong to dated securities, not to the filing body", () => {
  const a = { ...filing, index_sha256: "a".repeat(64) };
  const b = {
    ...filing,
    code: "002",
    seen: later,
    index_sha256: "b".repeat(64),
  };
  const data = { ...catalog, filings: [a, b] };
  const [row] = disclosures(data, { code: "002" });
  assert.equal(row.index_sha256, b.index_sha256);
  assert.equal(row.body, "missing");
  assert.equal(row.body_sha256, null);
  assert.deepEqual(
    row.securities.map((s) => s.index_sha256),
    [a.index_sha256, b.index_sha256],
  );
  assert.equal(
    JSON.stringify(disclosures(data, { asOf: seen })).includes(b.index_sha256),
    false,
  );
  assert.throws(() =>
    disclosures({
      ...catalog,
      filings: [a, { ...a, index_sha256: b.index_sha256 }],
    }),
  );
  assert.throws(() =>
    disclosures({ ...catalog, filings: [{ ...a, index_sha256: "invalid" }] }),
  );
});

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

test("keep no award and normal completion separate from acceptance and termination", () => {
  const stages = ["no_award", "completion", "acceptance", "termination"];
  const subject = { type: "project", region: "NE", project: "P", lot: "1" };
  const filings = stages.map((stage, index) => ({
    ...filing,
    id: String(index),
    subject: { ...subject, stage, lot: index === 0 ? "2" : "1" },
  }));
  const { groups } = diligence(disclosures({ ...catalog, filings }));
  assert.deepEqual(
    groups.map((g) =>
      g.reports.map(({ subject: s }) => s?.type === "project" && s.stage),
    ),
    [["no_award"], ["completion", "acceptance", "termination"]],
  );
  for (const field of ["project", "region"])
    assert.throws(() =>
      disclosures({
        ...catalog,
        filings: [
          {
            ...filing,
            subject: { ...subject, stage: "completion", [field]: null },
          },
        ],
      }),
    );
});

test("matching project codes cannot turn a notice, patent, vacancy and shipment into one filing group", () => {
  const stages = [
    "tender",
    "contract",
    "patent_application",
    "patent_grant",
    "hiring",
    "supply",
  ];
  const filings = stages.map((stage, i) => ({
    ...filing,
    id: String(i),
    subject: { type: "project", region: "NW", project: "P", lot: "01", stage },
  }));
  const { groups, audit } = diligence(disclosures({ ...catalog, filings }), [
    { left: "0", right: "1", same: true },
    { left: "2", right: "3", same: true },
    { left: "1", right: "5", same: false },
    { left: "3", right: "4", same: false },
  ]);
  assert.deepEqual(
    groups.map((g) => g.reports.map((r) => r.id)),
    [["0", "1"], ["2", "3"], ["4"], ["5"]],
  );
  assert.deepEqual(audit, {
    checked: 4,
    false_merges: 0,
    missed_merges: 0,
    unknown_pairs: 0,
  });
  // Standalone source references must never be mistaken for filing subjects.
  assert.throws(() =>
    disclosures({
      ...catalog,
      filings: [
        {
          ...filing,
          subject: { type: "hiring", stage: "announcement", notice: "N-1" },
        },
      ],
    }),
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

test("platform versions are independent but an exact URL only adds one mention", () => {
  // Same article in a downloaded note and the title in an RSS snapshot.
  const note = { ...post, platform: "zhihu", file_sha256: "1".repeat(64) };
  const feed = { ...post, file_sha256: "2".repeat(64) };
  const edit = {
    ...note,
    version: 2,
    first_seen: later,
    file_sha256: "3".repeat(64),
  };
  const copy = {
    ...post,
    source: "copy",
    origin: note.source,
    platform: "douyin",
    first_seen: later,
  };
  const records = [
    edit,
    note,
    feed,
    copy,
    note,
    { ...feed, first_seen: "2026-01-02T08:00:00+08:00" },
  ];
  const before = {
    independent_sources: 1,
    mentions: 1,
    platforms: ["rss", "zhihu"],
    outages: 0,
  };
  assert.deepEqual(
    attention({ ...social, records }, [note.source], seen),
    before,
  );
  const expected = {
    ...before,
    mentions: 2,
    platforms: ["douyin", "rss", "zhihu"],
  };
  assert.deepEqual(
    attention({ ...social, records }, [note.source, "copy"], later),
    expected,
  );
  assert.deepEqual(
    attention(
      { ...social, records: records.toReversed() },
      [note.source],
      later,
    ),
    expected,
  );
  const removed = {
    ...feed,
    version: 2,
    first_seen: later,
    published: null,
    deleted: true,
  };
  assert.deepEqual(
    attention(
      { ...social, records: [...records, removed] },
      [note.source],
      later,
    ),
    { ...expected, platforms: ["douyin", "zhihu"] },
  );
});

test("a tombstone cannot turn a known repost into independent evidence", () => {
  const copy = {
    ...post,
    source: "copy",
    origin: post.source,
    platform: "douyin",
  };
  const removed = {
    ...copy,
    deleted: true,
    version: 2,
    origin: null,
    published: null,
    first_seen: later,
  };
  const history = { ...social, records: [post, removed, copy] };
  const sources = [post.source, "copy"];
  assert.equal(attention(history, sources, seen).mentions, 2);
  assert.deepEqual(attention(history, sources, later), {
    independent_sources: 1,
    mentions: 1,
    platforms: ["rss"],
    outages: 0,
  });
});

test("contradictory attribution, missing publication times and outages cannot create support", (t) => {
  const cited = { ...post, origin: "original" };
  const note = {
    ...post,
    platform: "zhihu",
    origin: "elsewhere",
    first_seen: later,
  };
  const unknown = {
    ...note,
    platform: "douyin",
    first_seen: seen,
    published: null,
  };
  const input = {
    ...social,
    records: [cited, unknown, note],
    outages: [{ first_seen: later }],
  };
  assert.deepEqual(attention(input, [post.source], seen), {
    independent_sources: 1,
    mentions: 1,
    platforms: ["rss"],
    outages: 0,
  });
  assert.deepEqual(attention(input, [post.source], later), {
    independent_sources: 0,
    mentions: 0,
    platforms: [],
    outages: 1,
  });
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  appendClaims(db, batch);
  const earlier = timeline(db, catalog, input, "A", seen).events[0]!;
  const current = timeline(db, catalog, input, "A", later).events[0]!;
  assert.ok(!earlier.questions.includes("check_social_attribution"));
  assert.ok(current.questions.includes("check_social_attribution"));
  assert.equal(current.status, "reported");
  assert.deepEqual(current.row, earlier.row);
});

test("a newer revision cannot hide a collision or reverse observation order", () => {
  const revision = { ...post, first_seen: later, version: 2 };
  const check = (records: unknown[]) =>
    attention({ ...social, records }, [post.source], later);
  assert.throws(
    () => check([post, revision, { ...post, origin: "changed" }]),
    /conflict/,
  );
  assert.throws(
    () =>
      check([
        { ...post, file_sha256: "a".repeat(64) },
        { ...post, file_sha256: "b".repeat(64) },
      ]),
    /conflict/,
  );
  const caption = (text: string) => ({
    ...post,
    segments: [{ start_ms: 10, end_ms: 20, text }],
  });
  assert.throws(
    () => check([caption("sample"), caption("system")]),
    /conflict/,
  );
  assert.throws(() => check([post, { ...post, version: 2 }]), /chronology/);
  assert.throws(
    () =>
      check([
        { ...post, first_seen: later },
        { ...post, version: 2 },
      ]),
    /chronology/,
  );
  assert.throws(() => check([{ ...post, published: later }]), /invalid time/);
});

test("ten copies add attention only, later disputes do not rewrite history", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  appendClaims(db, batch);
  const a = timeline(db, catalog, social, "A", seen).events[0];
  const twoCodes = {
    ...catalog,
    entities: [entity, { ...entity, code: "002" }],
    filings: [filing, { ...filing, code: "002" }],
  };
  assert.deepEqual(timeline(db, twoCodes, social, "A", seen).events[0], a);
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
