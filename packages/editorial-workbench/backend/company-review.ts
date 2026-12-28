import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { queryClaims } from "./company-events.ts";
import { discussionAt, disclosures, diligence } from "./disclosures.ts";

const url = z.url({ protocol: /^https$/ }).refine((s) => {
  const u = new URL(s);
  return !(u.username || u.password || u.search || u.hash);
});
const title = z
  .string()
  .trim()
  .min(1)
  .max(280)
  .regex(/^[^<>\u0000-\u001f]+$/);
const review = z.strictObject({
  schema: z.literal("event-review.v1"),
  as_of: z.iso.datetime({ precision: 3 }),
  approved: z.literal(true),
  items: z
    .array(
      z.strictObject({
        id: z.string(),
        sha256: z.string().regex(/^[a-f0-9]{64}$/),
        source: url,
        en: title,
        "zh-CN": title,
      }),
    )
    .min(1)
    .max(100),
});
export function projection(db: DatabaseSync, input: unknown, now = new Date()) {
  const approved = review.parse(input);
  const age = now.getTime() - Date.parse(approved.as_of);
  if (age < 0 || age > 86400000) throw Error("review expired");
  const rows = queryClaims(db).results;
  const ids = new Set<string>();
  const items = approved.items.map((item) => {
    const row = rows.find((r) => r.id === item.id);
    if (
      !row ||
      row.sha256 !== item.sha256 ||
      !row.available ||
      row.available > approved.as_of ||
      ids.has(row.id) ||
      !row.evidence.some(
        (e) => e.source === item.source && e.medium === "original",
      )
    )
      throw Error("review invalid");
    ids.add(row.id);
    return {
      source: item.source,
      en: item.en,
      "zh-CN": item["zh-CN"],
      available: row.available,
      disputed: row.disputed_fields.length > 0,
    };
  });
  return { schema: "reviewed-events.v1", reviewed_at: approved.as_of, items };
}

export function timeline(
  db: DatabaseSync,
  catalog: unknown,
  social: unknown,
  issuer: string,
  asOf: string,
) {
  const filings = disclosures(catalog, { issuer, asOf });
  const rows = queryClaims(db, { issuer, asOf }).results;
  const discussion = discussionAt(social, asOf);
  const events = rows
    .map((row) => {
      const sources = [...new Set(row.evidence.map((e) => e.source))];
      const { counts, unresolved } = discussion(sources);
      const missing = filings.filter(
        (f) => f.claims.includes(row.id) && f.body === "missing",
      );
      const questions = [
        ...(unresolved ? ["check_social_attribution"] : []),
        ...row.disputed_fields.map((field) => "dispute:" + field),
        ...missing.map((f) => "missing_body:" + f.id),
        ...(!row.event ? ["event_date_unknown"] : []),
        ...(row.evidence.some((e) => e.medium === "summary")
          ? ["check_original"]
          : []),
      ];
      return {
        row,
        questions,
        filings: filings
          .filter((f) => f.claims.includes(row.id))
          .map((f) => f.id),
        status: row.disputed_fields.length ? "disputed" : "reported",
        ...counts,
      };
    })
    .sort((a, b) => a.row.available!.localeCompare(b.row.available!));
  return {
    schema: "company-timeline.v1",
    as_of: asOf,
    issuer,
    events,
    diligence: diligence(filings),
  };
}
