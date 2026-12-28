import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { normalize } from "../shared/materials.ts";

import {
  availability,
  canonical,
  disputedFields,
  historyEntry,
  key,
  matchesClaim,
  maxReviewBytes,
  maxReviewRows,
  revision,
  stamp,
  text,
  type Revision,
} from "../shared/claims.ts";

export const batch = z.strictObject({
  schema: z.literal("company-events.v1"),
  claims: z.array(revision).min(1).max(1000),
});

const digest = (s: string) => createHash("sha256").update(s).digest("hex");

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

// A single statement reads the version inventory and the unfiltered rows
// from one SQLite snapshot. Never build this envelope from query results.
function readLedger(db: DatabaseSync, privateRows?: Revision[]) {
  const records = db.prepare(`SELECT id, version, body, available,
    max(version) OVER (PARTITION BY id) AS head,
    count(*) OVER (PARTITION BY id) AS total
    FROM company_events_v1 ORDER BY id, version`);
  const heads: [string, number][] = [];
  let bytes = 0;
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
    if (privateRows) {
      bytes += Buffer.byteLength(body);
      if (
        bytes > maxReviewBytes ||
        privateRows.length >= maxReviewRows ||
        canonical(row) !== body
      )
        throw Error("invalid or oversized review");
      privateRows.push(row);
    }
    results.push(historyEntry(row, digest(body), at));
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

export function exportHistory(db: DatabaseSync) {
  return readLedger(db);
}

// Only an explicit review export includes original excerpts and private notes.
// Build both representations in the same pass over one SQLite snapshot.
export function exportReview(db: DatabaseSync) {
  const claims: Revision[] = [];
  const { manifest } = readLedger(db, claims);
  const snapshot = {
    schema: "company-events.review.v1",
    history_sha256: manifest.sha256,
    claims,
  };
  if (Buffer.byteLength(JSON.stringify(snapshot)) + 1 > maxReviewBytes)
    throw Error("oversized review");
  return snapshot;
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
    if (!matchesClaim(row, query)) continue;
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
