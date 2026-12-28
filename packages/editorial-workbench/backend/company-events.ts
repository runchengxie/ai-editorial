import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { normalize } from "../shared/materials.ts";

const text = z
  .string()
  .min(1)
  .max(20000)
  .refine((s) => !!s.trim() && !s.includes("\0"));
const key = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/);
const stamp = z.iso
  .datetime({ offset: true })
  .refine((s) => Number.isFinite(Date.parse(s)) && !/\.\d{4}/.test(s));
const interval = z
  .strictObject({
    start: z.iso.date(),
    end: z.iso.date(),
    precision: z.enum(["day", "month", "quarter", "year", "range"]),
  })
  .refine(
    (v) => v.start <= v.end && (v.precision !== "day" || v.start === v.end),
  );

const field = z.enum([
  "issuer",
  "product",
  "unit",
  "kind",
  "assertion",
  "event",
]);
const evidence = z
  .strictObject({
    fields: z.array(field).min(1).max(6),
    stance: z.enum(["support", "refute"]),
    medium: z.enum(["original", "summary"]),
    source: text,
    location: text,
    source_sha256: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .optional(),
    excerpt: text,
    quote: text,
    published: stamp.nullable(),
    publication_precision: z.enum([
      "timestamp",
      "date_end_proxy",
      "sec_acceptance",
      "unknown",
    ]),
    first_seen: stamp.nullable(),
  })
  .refine(
    (e) =>
      e.excerpt.includes(e.quote) &&
      (e.published === null) === (e.publication_precision === "unknown") &&
      (!e.published ||
        !e.first_seen ||
        Date.parse(e.published) <= Date.parse(e.first_seen)),
  );

const revision = z
  .strictObject({
    id: key,
    version: z.int().positive(),
    effective: stamp.nullable(),
    issuer: key,
    product: text,
    unit: text.nullable(),
    kind: key,
    assertion: text,
    event: interval.nullable(),
    note: text,
    evidence: z.array(evidence).min(1).max(128),
  })
  .refine((row) =>
    field.options.every(
      (f) =>
        row[f] === null ||
        row.evidence.some(
          (e) => e.stance === "support" && e.fields.includes(f),
        ),
    ),
  );

export const batch = z.strictObject({
  schema: z.literal("company-events.v1"),
  claims: z.array(revision).min(1).max(1000),
});

type Revision = z.infer<typeof revision>;
const digest = (s: string) => createHash("sha256").update(s).digest("hex");

// A correction is a complete snapshot. Even one later counter-source must
// withhold the whole correction until that source was observable.
function availability(row: Revision) {
  if (!row.effective) return null;
  let at = Date.parse(row.effective);
  for (const e of row.evidence) {
    if (!e.published || !e.first_seen) return null;
    at = Math.max(at, Date.parse(e.first_seen), Date.parse(e.published));
  }
  return at;
}

function canonical(row: Revision) {
  const entries = row.evidence.map((e) =>
    JSON.stringify({
      ...e,
      fields: [...new Set(e.fields)].sort(),
    }),
  );
  return JSON.stringify({
    ...row,
    evidence: [...new Set(entries)].sort().map((s) => JSON.parse(s)),
  });
}

export function appendClaims(db: DatabaseSync, input: unknown) {
  const { claims } = batch.parse(input);
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS company_events_v1 (
      id TEXT NOT NULL, version INTEGER NOT NULL, body TEXT NOT NULL,
      available INTEGER, effective INTEGER, PRIMARY KEY(id, version)
    ) STRICT`);
    const find = db.prepare(
      "SELECT body FROM company_events_v1 WHERE id=? AND version=?",
    );
    const last = db.prepare(
      "SELECT max(version) AS n, max(available) AS at, max(effective) AS since FROM company_events_v1 WHERE id=?",
    );
    const insert = db.prepare(
      "INSERT INTO company_events_v1 VALUES(?,?,?,?,?)",
    );
    let inserted = 0;
    for (const row of claims) {
      const body = canonical(row);
      const existing = find.get(row.id, row.version);
      if (existing) {
        if (existing.body !== body) throw Error("conflicting revision");
        continue;
      }
      const prev = last.get(row.id)!;
      const at = availability(row);
      const effective =
        row.effective === null ? null : Date.parse(row.effective);
      if (
        row.version !== Number(prev.n) + 1 ||
        (effective !== null &&
          prev.since !== null &&
          effective < Number(prev.since)) ||
        (at !== null && prev.at !== null && at <= Number(prev.at))
      )
        throw Error("out of sequence");
      insert.run(row.id, row.version, body, at, effective);
      inserted++;
    }
    db.exec("COMMIT");
    return { inserted, duplicates: claims.length - inserted };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

type Filter = {
  asOf?: string;
  id?: string;
  issuer?: string;
  kind?: string;
  query?: string;
  history?: boolean;
};

function disputedFields(row: Revision) {
  const refuted = row.evidence
    .filter((e) => e.stance === "refute")
    .flatMap((e) => e.fields);
  return [...new Set(refuted)].sort();
}

// A single statement reads the version inventory and the unfiltered rows
// from one SQLite snapshot. Never build this envelope from query results.
export function exportHistory(db: DatabaseSync) {
  const records = db.prepare(`SELECT id, version, body, available,
    max(version) OVER (PARTITION BY id) AS head,
    count(*) OVER (PARTITION BY id) AS total
    FROM company_events_v1 ORDER BY id, version`);
  const heads: [string, number][] = [];
  const results = [];
  for (const r of records.iterate()) {
    const body = String(r.body);
    const row = revision.parse(JSON.parse(body));
    const at = availability(row);
    if (
      r.head !== r.total ||
      r.id !== row.id ||
      r.version !== row.version ||
      r.available !== at
    )
      throw Error("inconsistent claim history");
    if (row.version === r.head) heads.push([row.id, row.version]);
    // Fixed ASCII keys in ascending order, including nested evidence.
    // The consumer hashes compact UTF-8 JSON with recursively sorted keys.
    results.push({
      available: at === null ? null : new Date(at).toISOString(),
      disputed_fields: disputedFields(row),
      effective: row.effective,
      evidence: row.evidence.map((e) => ({
        first_seen: e.first_seen,
        publication_precision: e.publication_precision,
        published: e.published,
        source_sha256: e.source_sha256 ?? null,
      })),
      id: row.id,
      issuer: row.issuer,
      sha256: digest(body),
      version: row.version,
    });
  }
  return {
    schema: "company-events.history.v1",
    scope: "all_versions",
    as_of: null,
    manifest: {
      row_count: results.length,
      heads,
      sha256: digest(JSON.stringify(results)),
    },
    results,
  };
}

export function queryClaims(db: DatabaseSync, filter: Filter = {}) {
  const cutoff =
    filter.asOf === undefined ? null : Date.parse(stamp.parse(filter.asOf));
  const query =
    filter.query === undefined ? "" : normalize(text.parse(filter.query));
  // Rank before applying mutable filters. A correction can change the issuer
  // or kind, and a search must never resurrect an obsolete value.
  const rows = db.prepare(`WITH visible AS (
    SELECT *, row_number() OVER (PARTITION BY id ORDER BY version DESC) AS rank
    FROM company_events_v1 WHERE (? IS NULL OR available <= ?) AND (? IS NULL OR id = ?)
  ) SELECT body, available FROM visible WHERE ? OR rank=1 ORDER BY id, version`);
  const id = filter.id === undefined ? null : key.parse(filter.id);
  const results = [];
  for (const r of rows.iterate(
    cutoff,
    cutoff,
    id,
    id,
    Number(!!filter.history),
  )) {
    const body = String(r.body);
    const row = revision.parse(JSON.parse(body));
    if (
      (filter.issuer !== undefined && row.issuer !== filter.issuer) ||
      (filter.kind !== undefined && row.kind !== filter.kind)
    )
      continue;
    if (
      query &&
      ![
        row.product,
        row.issuer,
        row.assertion,
        row.note,
        row.kind,
        row.unit,
        ...row.evidence.map((e) => e.excerpt),
      ].some((s) => s && normalize(s).includes(query))
    )
      continue;
    results.push({
      ...row,
      sha256: digest(body),
      available:
        r.available === null
          ? null
          : new Date(Number(r.available)).toISOString(),
      disputed_fields: disputedFields(row),
      evidence: row.evidence.map((e) => ({
        ...e,
        excerpt_sha256: digest(e.excerpt),
      })),
    });
  }
  return {
    schema: "company-events.result.v1",
    as_of: filter.asOf ?? null,
    results,
  };
}
