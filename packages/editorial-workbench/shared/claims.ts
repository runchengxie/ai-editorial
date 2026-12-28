import { z } from "zod";
import { normalize } from "./materials.ts";

export const maxReviewBytes = 8 * 1024 * 1024;
export const maxReviewRows = 2000;

export const text = z
  .string()
  .min(1)
  .max(20000)
  .refine((s) => !!s.trim() && !s.includes("\0"));
export const key = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/);
export const stamp = z.iso
  .datetime({ offset: true })
  .refine((s) => Number.isFinite(Date.parse(s)) && !/\.\d{4}/.test(s));
const interval = z
  .strictObject({
    start: z.iso.date(),
    end: z.iso.date(),
    precision: z.enum(["day", "month", "quarter", "year", "range"]),
  })
  .refine((v) => v.start <= v.end && (v.precision !== "day" || v.start === v.end));

export const field = z.enum(["issuer", "product", "unit", "kind", "assertion", "event"]);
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
    publication_precision: z.enum(["timestamp", "date_end_proxy", "sec_acceptance", "unknown"]),
    first_seen: stamp.nullable(),
  })
  .refine(
    (e) =>
      e.excerpt.includes(e.quote) &&
      (e.published === null) === (e.publication_precision === "unknown") &&
      (!e.published || !e.first_seen || Date.parse(e.published) <= Date.parse(e.first_seen)),
  );

export const revision = z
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
        row[f] === null || row.evidence.some((e) => e.stance === "support" && e.fields.includes(f)),
    ),
  );

export type Revision = z.infer<typeof revision>;
export type ClaimField = z.infer<typeof field>;

// A correction is a complete snapshot. Even one later counter-source must
// withhold the whole correction until that source was observable.
export function availability(row: Revision) {
  if (!row.effective) return null;
  let at = Date.parse(row.effective);
  for (const e of row.evidence) {
    if (!e.published || !e.first_seen) return null;
    at = Math.max(at, Date.parse(e.first_seen), Date.parse(e.published));
  }
  return at;
}

export function canonical(row: Revision) {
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

export function disputedFields(row: Revision) {
  const refuted = row.evidence.filter((e) => e.stance === "refute").flatMap((e) => e.fields);
  return [...new Set(refuted)].sort();
}

export function matchesClaim(row: Revision, normalized: string) {
  return (
    !normalized ||
    [
      row.product,
      row.issuer,
      row.assertion,
      row.note,
      row.kind,
      row.unit,
      ...row.evidence.map((e) => e.excerpt),
    ].some((s) => s && normalize(s).includes(normalized))
  );
}

export function historyEntry(row: Revision, sha256: string, at = availability(row)) {
  // Fixed ASCII keys in ascending order, including nested evidence.
  // The consumer hashes compact UTF-8 JSON with recursively sorted keys.
  return {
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
    sha256,
    version: row.version,
  };
}
