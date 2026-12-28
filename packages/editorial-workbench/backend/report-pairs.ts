import { z } from "zod";
import {
  funding,
  key,
  pairId,
  pairLabels,
  patentStages,
  project,
  projectActivity,
  stamp,
} from "./disclosures.ts";
import { normalize } from "../shared/materials.ts";

// Evaluate mentions, not exchange filings. No curated deal key is accepted.
const terms = funding
  .omit({ deal: true })
  .extend({
    qualifier: z.enum(["exact", "over", "under", "approximate"]).nullable(),
  })
  .refine((r) => (r.amount === null) === (r.qualifier === null));
// An OCDS process ID is a source field, never a curated grouping label.
// Validate the published prefix and preserve the case of the local component.
const projectMention = project
  .extend({
    region: key.nullable(),
    project: key.nullable(),
    ocid: z
      .string()
      .max(240)
      .regex(/^ocds-[a-z0-9]{6}-[^\s\p{C}]+$/u)
      .optional(),
  })
  .refine(
    (s) =>
      projectActivity(s.stage) === "procurement" ||
      (!s.ocid && s.region !== null && s.project !== null),
  );

// Only the offline pairing exercise accepts these source references. An
// unknown identifier is explicit null, never a manufactured procurement lot.
const reference = key
  .refine(
    (s) => !/^(?:n\/?a|unknown|[-?—]+|未知)$/i.test(s) && !/\p{C}/u.test(s),
  )
  .nullable();
const patent = z
  .strictObject({
    type: z.literal("patent"),
    stage: z.enum(patentStages),
    office: z
      .string()
      .trim()
      .regex(/^[A-Z]{2}$/)
      .nullable(),
    application: reference,
  })
  .refine(
    (s) =>
      s.office !== "US" ||
      s.application === null ||
      /^\d{2}\/\d{3},?\d{3}$/.test(s.application),
  );
const hiring = z.strictObject({
  type: z.literal("hiring"),
  stage: z.enum(["announcement", "amendment", "withdrawal"]),
  notice: reference,
});
const supply = z.strictObject({
  type: z.literal("supply"),
  stage: z.enum(["planned", "dispatched", "arrived", "accepted"]),
  supplier: reference,
  program: reference,
  reference,
});
const report = z.strictObject({
  id: key,
  issuer: key,
  source: z
    .url({ protocol: /^https$/ })
    .max(4000)
    .transform((s) => {
      const url = new URL(s);
      if (url.username || url.password || url.hash)
        throw Error("use a document URL and a separate locator");
      return url.href;
    }),
  location: key,
  day: z.iso.date().nullable(),
  subject: z.discriminatedUnion("type", [
    projectMention,
    terms,
    patent,
    hiring,
    supply,
  ]),
});
const collection = z.strictObject({
  schema: z.literal("diligence-reports.v1"),
  observed: stamp,
  reports: z.array(report).min(2).max(100),
});
type Report = z.infer<typeof report>;

// Avoid converting stated decimal amounts to binary floating point.
function decimal(amount: string | null) {
  if (!amount?.includes(".")) return amount;
  return amount.replace(/0+$/, "").replace(/\.$/, "");
}
function compare(left: Report, right: Report) {
  const a = left.subject,
    b = right.subject;
  const differences: string[] = [],
    missing: string[] = [];
  let match: boolean | null = null;
  let days: number | null = null;
  let scope: "procurement_lot" | undefined;

  // Compare only the fields identifying the source record. Keep the two
  // reported stages in ID order without assuming a sequence or an outcome.
  function compareReference(
    scope: "patent_application" | "hiring_notice" | "supply_reference",
    stages: [string, string],
    fields: [string, string | null, string | null][],
  ) {
    for (const [name, x, y] of fields) {
      if (x === null || y === null) missing.push(name);
      else if (x !== y) differences.push(name);
    }
    return {
      left: left.id,
      right: right.id,
      scope,
      stages,
      match: missing.length ? null : !differences.length,
      days: null,
      differences,
      missing,
    };
  }

  if (a.type === "project" && b.type === "project") {
    for (const field of ["region", "project"] as const) {
      const x = a[field],
        y = b[field];
      if (x === null || y === null) missing.push(field);
      else if (normalize(x) !== normalize(y)) differences.push(field);
    }
    if (a.lot === null || b.lot === null) missing.push("lot");
    if (projectActivity(a.stage) !== projectActivity(b.stage)) {
      differences.push("activity");
      match = false;
    } else if (a.ocid || b.ocid) {
      // A call-off can have its own reference and delivery area. Keep both
      // discrepancies visible. Sharing a lot says nothing about contract identity.
      scope = "procurement_lot";
      if (a.lot && b.lot && a.lot !== b.lot) differences.push("lot");
      if (!a.ocid || !b.ocid) missing.push("ocid");
      else if (a.ocid !== b.ocid) differences.push("ocid");
      if (a.ocid && b.ocid && a.lot && b.lot)
        match = a.ocid === b.ocid && a.lot === b.lot;
    } else if (a.lot && b.lot) {
      if (normalize(a.lot) !== normalize(b.lot)) differences.push("lot");
      if (!missing.length) match = !differences.length;
    }
  } else if (a.type === "patent" && b.type === "patent") {
    // Ignore the grouping comma only when both records use the US series.
    const us = a.office === "US" && b.office === "US";
    const number = (value: string | null) =>
      us && value ? value.replace(",", "") : value;
    return compareReference(
      "patent_application",
      [a.stage, b.stage],
      [
        ["office", a.office, b.office],
        ["application", number(a.application), number(b.application)],
      ],
    );
  } else if (a.type === "hiring" && b.type === "hiring") {
    return compareReference(
      "hiring_notice",
      [a.stage, b.stage],
      [["notice", a.notice, b.notice]],
    );
  } else if (a.type === "supply" && b.type === "supply") {
    return compareReference(
      "supply_reference",
      [a.stage, b.stage],
      [
        ["supplier", a.supplier, b.supplier],
        ["program", a.program, b.program],
        ["reference", a.reference, b.reference],
      ],
    );
  } else if (a.type === "funding" && b.type === "funding") {
    const one = { ...a, amount: decimal(a.amount) },
      two = { ...b, amount: decimal(b.amount) };
    for (const field of ["currency", "amount", "round", "qualifier"] as const) {
      if (one[field] === null || two[field] === null) missing.push(field);
      else if (one[field] !== two[field]) differences.push(field);
    }
    if (!left.day || !right.day) missing.push("day");
    else {
      days = Math.abs(Date.parse(left.day) - Date.parse(right.day)) / 86400000;
      const exact =
        a.currency !== null &&
        a.currency === b.currency &&
        a.qualifier === "exact" &&
        b.qualifier === "exact";
      if (days <= 31 && exact && one.amount !== "0" && !differences.length)
        match = true;
      if (
        days > 31 &&
        (differences.includes("round") ||
          (exact && differences.includes("amount")))
      )
        match = false;
    }
  }
  return {
    left: left.id,
    right: right.id,
    ...(scope ? { scope } : {}),
    match,
    days,
    differences,
    missing,
  };
}

export function reportPairs(input: unknown, comparisons: unknown = []) {
  const { observed, reports } = collection.parse(input);
  const identities = new Set<string>(),
    locations = new Set<string>();
  const documents = new Map<string, string | null>();
  for (const r of reports) {
    const loc = JSON.stringify([r.source, normalize(r.location)]);
    if (identities.has(r.id) || locations.has(loc))
      throw Error("duplicate mention");
    if (documents.has(r.source) && documents.get(r.source) !== r.day)
      throw Error("inconsistent publication day");
    if (r.day && r.day > observed.slice(0, 10))
      throw Error("unobserved report");
    identities.add(r.id);
    locations.add(loc);
    documents.set(r.source, r.day);
  }
  // Enumerate the full candidate set before reading judgments. Do not
  // propagate links through a third document or count within-document pairs.
  reports.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const pairs = [];
  for (const [i, left] of reports.entries()) {
    for (const right of reports.slice(i + 1)) {
      if (
        left.source !== right.source &&
        left.issuer === right.issuer &&
        left.subject.type === right.subject.type
      )
        pairs.push(compare(left, right));
    }
  }
  const labels = new Map(
    pairLabels(comparisons, true).map((p) => [pairId(p.left, p.right), p.same]),
  );
  const audit = {
    checked: 0,
    true_merges: 0,
    true_splits: 0,
    false_merges: 0,
    missed_merges: 0,
    unknown_pairs: 0,
    unlabelled: 0,
  };
  for (const p of pairs) {
    const id = pairId(p.left, p.right),
      expected = labels.get(id);
    labels.delete(id);
    if (expected == null) audit.unlabelled++;
    else if (p.match === null) audit.unknown_pairs++;
    else {
      audit.checked++;
      if (p.match) audit[expected ? "true_merges" : "false_merges"]++;
      else audit[expected ? "missed_merges" : "true_splits"]++;
    }
  }
  if (labels.size) throw Error("judgment outside candidate set");
  return {
    schema: "report-pairs.v1",
    observed,
    documents: documents.size,
    mentions: reports.length,
    pairs,
    audit,
  };
}
