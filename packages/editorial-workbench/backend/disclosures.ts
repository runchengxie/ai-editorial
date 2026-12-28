import { z } from "zod";
import { normalize } from "../shared/materials.ts";

export const key = z.string().trim().min(1).max(240);
export const stamp = z.iso
  .datetime({ offset: true })
  .refine((s) => Number.isFinite(Date.parse(s)) && !/\.\d{4}/.test(s));
const market = z.enum(["SSE", "SZSE", "BSE", "SEC"]);
const sha = z.string().regex(/^[a-f0-9]{64}$/);
const entity = z
  .strictObject({
    issuer: key,
    market,
    code: key,
    aliases: z.array(key).min(1),
    parent: key.nullable(),
    from: z.iso.date(),
    to: z.iso.date().nullable(),
    seen: stamp,
  })
  .refine((e) => (!e.to || e.to >= e.from) && e.issuer !== e.parent);
export const procurementStages = [
  "tender",
  "candidate",
  "award",
  "no_award",
  "contract",
  "acceptance",
  "completion",
  "termination",
] as const;
export const patentStages = ["patent_application", "patent_grant"] as const;
const stage = z.enum([
  ...procurementStages,
  ...patentStages,
  "hiring",
  "supply",
]);
// Old catalogs store these activities under one subject type. Keep the
// stages of one activity together without joining unrelated number systems.
export function projectActivity(value: z.infer<typeof stage>) {
  if (patentStages.some((s) => s === value)) return "patent";
  if (procurementStages.some((s) => s === value)) return "procurement";
  return value;
}

export const project = z.strictObject({
  type: z.literal("project"),
  project: key,
  lot: key.nullable(),
  region: key,
  stage,
});
export const funding = z.strictObject({
  type: z.literal("funding"),
  deal: key,
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .nullable(),
  amount: z
    .string()
    .regex(/^(0|[1-9]\d*)(\.\d+)?$/)
    .nullable(),
  round: key.nullable(),
});
const subject = z.discriminatedUnion("type", [project, funding]);
const filing = z
  .strictObject({
    id: key,
    issuer: key,
    market,
    code: key,
    day: z.iso.date(),
    form: key,
    title: key,
    url: z.url({ protocol: /^https$/ }),
    published: stamp.nullable(),
    seen: stamp,
    amends: key.nullable(),
    index_sha256: sha.optional(),
    body_sha256: sha.nullable(),
    attachments: z.array(key),
    claims: z.array(key),
    subject: subject.nullable(),
  })
  .refine(
    (f) =>
      (!f.published || Date.parse(f.published) <= Date.parse(f.seen)) &&
      (f.market !== "SEC" || /^\d{10}-\d{2}-\d{6}$/.test(f.id)),
  );
const catalog = z.strictObject({
  schema: z.literal("disclosures.v1"),
  entities: z.array(entity),
  filings: z.array(filing),
});
type Filing = z.infer<typeof filing>;
type Security = Pick<Filing, "code" | "seen" | "index_sha256">;
type Document = Omit<Filing, keyof Security>;
type Filter = {
  asOf?: string;
  market?: string;
  code?: string;
  issuer?: string;
  name?: string;
  from?: string;
  to?: string;
  parent?: string;
};

export function disclosures(input: unknown, opts: Filter = {}) {
  const { entities, filings } = catalog.parse(input);
  const until =
    opts.asOf === undefined ? Infinity : Date.parse(stamp.parse(opts.asOf));
  if (opts.market !== undefined) market.parse(opts.market);
  const from = z.iso.date().optional().parse(opts.from),
    to = z.iso.date().optional().parse(opts.to);
  if (from && to && from > to) throw Error("date range");
  const visible = new Map<
    string,
    { document: Document; codes: Map<string, Security> }
  >();
  for (const f of filings) {
    if (Date.parse(f.seen) > until || (!f.published && opts.asOf !== undefined))
      continue;
    const { code, seen, index_sha256, ...document } = f;
    const link = { code, seen, index_sha256 };
    const prior = visible.get(f.id);
    if (!prior) {
      visible.set(f.id, { document, codes: new Map([[code, link]]) });
      continue;
    }
    // A CNINFO row identifies a document *and* one of its securities.
    // A new link may arrive later. The underlying filing must be identical.
    const receipt = prior.codes.get(code);
    if (
      JSON.stringify(prior.document) !== JSON.stringify(document) ||
      (receipt &&
        (receipt.seen !== seen || receipt.index_sha256 !== index_sha256)) ||
      (f.market === "SEC" && !receipt)
    )
      throw Error("reused filing id");
    prior.codes.set(code, link);
  }
  const rows = [];
  for (const { document: f, codes } of visible.values()) {
    if (
      (opts.market && opts.market !== f.market) ||
      (opts.issuer && opts.issuer !== f.issuer) ||
      (from && f.day < from) ||
      (to && f.day > to)
    )
      continue;
    const securities = [...codes.values()]
      .map((link) => {
        const identities = entities.filter(
          (e) =>
            e.market === f.market &&
            e.code === link.code &&
            e.from <= f.day &&
            (!e.to || e.to >= f.day) &&
            Date.parse(e.seen) <= until,
        );
        const identity =
          identities.length === 1 && identities[0].issuer === f.issuer
            ? identities[0]
            : null;
        return { ...link, identity };
      })
      .sort(
        (a, b) =>
          Date.parse(a.seen) - Date.parse(b.seen) ||
          a.code.localeCompare(b.code, "en"),
      );
    // Do not combine a name from one security with a parent from another.
    const match = securities.find(
      ({ code, identity }) =>
        (!opts.code || opts.code === code) &&
        (!opts.name ||
          identity?.aliases.some(
            (a) => normalize(a) === normalize(opts.name!),
          )) &&
        (!opts.parent || identity?.parent === opts.parent),
    );
    if (!match) continue;
    const previous = f.amends ? visible.get(f.amends)?.document : null;
    const linked =
      previous &&
      previous.issuer === f.issuer &&
      previous.market === f.market &&
      previous.id !== f.id &&
      previous.day <= f.day;
    rows.push({
      ...f,
      ...match,
      securities,
      body: f.body_sha256 ? "indexed" : "missing",
      amendment: f.amends ? (linked ? "linked" : "unresolved") : null,
    });
  }
  return rows.sort(
    (a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id),
  );
}

export function pairId(left: string, right: string) {
  return JSON.stringify([left, right].sort());
}
export function pairLabels(input: unknown, allowUnknown = false) {
  const labels = z
    .array(
      z.strictObject({ left: key, right: key, same: z.boolean().nullable() }),
    )
    .parse(input);
  const seen = new Set<string>();
  for (const { left, right, same } of labels) {
    const id = pairId(left, right);
    if (left === right || seen.has(id) || (same === null && !allowUnknown))
      throw Error("invalid comparison");
    seen.add(id);
  }
  return labels;
}

// A deal key identifies the financing, not one report's opinion on its terms.
export function diligence(
  rows: ReturnType<typeof disclosures>,
  comparisons: unknown = [],
) {
  const groups = new Map<string, Filing[]>();
  const unknown: string[] = [];
  for (const row of rows) {
    const s = row.subject;
    if (
      row.securities.some((link) => !link.identity) ||
      !s ||
      (s.type === "project" && !s.lot)
    ) {
      unknown.push(row.id);
      continue;
    }
    const id = JSON.stringify([
      row.issuer,
      s.type,
      ...(s.type === "project"
        ? [projectActivity(s.stage), s.region, s.project, s.lot]
        : [s.deal]),
    ]);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(row);
  }
  const labels = pairLabels(comparisons);
  const membership = new Map<string, string>();
  for (const [group, reports] of groups)
    for (const r of reports) membership.set(r.id, group);
  const audit = {
    false_merges: 0,
    missed_merges: 0,
    unknown_pairs: 0,
    checked: 0,
  };
  for (const pair of labels) {
    const left = membership.get(pair.left),
      right = membership.get(pair.right);
    if (!left || !right) {
      audit.unknown_pairs++;
      continue;
    }
    audit.checked++;
    if (left === right && !pair.same) audit.false_merges++;
    if (left !== right && pair.same) audit.missed_merges++;
  }
  return {
    audit,
    unknown,
    groups: [...groups.values()].map((reports) => {
      const terms = reports.flatMap((r) =>
        r.subject?.type === "funding" ? [r.subject] : [],
      );
      const conflicts = [],
        missing = [];
      if (terms.length)
        for (const k of ["currency", "amount", "round"] as const) {
          const values = new Set(terms.map((t) => t[k]));
          if (values.delete(null)) missing.push(k);
          if (values.size > 1) conflicts.push(k);
        }
      return {
        reports: reports.map((r) => ({
          id: r.id,
          claims: r.claims,
          subject: r.subject,
        })),
        conflicts,
        missing,
      };
    }),
  };
}

const post = z.object({
  platform: key,
  source: z.string().min(1).max(4000),
  version: z.int().positive(),
  origin: z.string().min(1).max(4000).nullable(),
  published: stamp.transform(Date.parse).nullable(),
  first_seen: stamp.transform(Date.parse),
  deleted: z.boolean(),
  file_sha256: sha.nullable().optional(),
  segments: z
    .array(
      z.object({
        start_ms: z.int().nonnegative().nullable(),
        end_ms: z.int().nonnegative().nullable(),
        text: z.string(),
      }),
    )
    .optional(),
});
type Post = z.infer<typeof post>;
type Link = { origins: Set<string>; platforms: Set<string> };

function visibleLinks(records: Post[], end: number) {
  // S1 numbers versions per (platform, URL). RSS may also list a native post.
  const streams = new Map<string, Map<number, Post>>();
  for (const p of records) {
    if (p.first_seen > end || (!p.deleted && p.published === null)) continue;
    if (p.published !== null && p.published > p.first_seen)
      throw Error("invalid time");
    const id = JSON.stringify([p.platform, p.source]);
    const stream = streams.get(id) ?? new Map<number, Post>();
    const prior = stream.get(p.version);
    if (prior && JSON.stringify(prior) !== JSON.stringify(p))
      throw Error("conflict");
    stream.set(p.version, p);
    streams.set(id, stream);
  }
  const links = new Map<string, Link>();
  for (const stream of streams.values()) {
    const revisions = [...stream.values()].sort(
      (a, b) => a.version - b.version,
    );
    let seen = -Infinity;
    let origin: string | null = null;
    for (const revision of revisions) {
      if (revision.first_seen <= seen) throw Error("ambiguous chronology");
      seen = revision.first_seen;
      // A tombstone often carries no attribution. Keep the last known link.
      if (!revision.deleted || revision.origin) origin = revision.origin;
    }
    const row = revisions.at(-1)!;
    const link = links.get(row.source) ?? {
      origins: new Set<string>(),
      platforms: new Set<string>(),
    };
    if (origin) link.origins.add(origin);
    if (!row.deleted) link.platforms.add(row.platform);
    links.set(row.source, link);
  }
  return links;
}

// Build one index per cutoff and reuse it for all claims in the timeline.
export function discussionAt(input: unknown, asOf: string) {
  const { records, outages } = z
    .object({
      schema: z.literal("social-snapshots.v1"),
      records: z.array(post),
      outages: z.array(z.object({ first_seen: stamp })),
    })
    .parse(input);
  const end = Date.parse(stamp.parse(asOf));
  const links = visibleLinks(records, end);
  const unavailable = outages.filter(
    (o) => Date.parse(o.first_seen) <= end,
  ).length;
  const resolved = new Map<string, string | null>();
  function root(source: string): string | null {
    let at = source;
    const path = new Set<string>();
    while (!resolved.has(at)) {
      const origins = links.get(at)?.origins;
      if (path.has(at) || (origins && origins.size > 1)) {
        resolved.set(at, null);
        break;
      }
      path.add(at);
      if (!origins?.size) {
        // The cited original may never have appeared in the social archive.
        resolved.set(at, at);
        break;
      }
      at = origins.values().next().value!;
    }
    const result = resolved.get(at) ?? null;
    for (const node of path) resolved.set(node, result);
    return result;
  }

  const totals = new Map<
    string,
    { mentions: number; platforms: Set<string> }
  >();
  for (const [source, link] of links) {
    if (!link.platforms.size) continue;
    const origin = root(source);
    if (origin === null) continue;
    const group = totals.get(origin) ?? {
      mentions: 0,
      platforms: new Set<string>(),
    };
    group.mentions++;
    for (const platform of link.platforms) group.platforms.add(platform);
    totals.set(origin, group);
  }
  return (sources: string[]) => {
    const roots = new Set<string>();
    let unresolved = false;
    for (const source of sources) {
      const origin = root(source);
      if (origin === null) unresolved = true;
      else roots.add(origin);
    }
    const platforms = new Set<string>();
    let mentions = 0;
    for (const origin of roots) {
      const group = totals.get(origin);
      if (!group) continue;
      mentions += group.mentions;
      for (const platform of group.platforms) platforms.add(platform);
    }
    return {
      unresolved,
      counts: {
        independent_sources: roots.size,
        mentions,
        platforms: [...platforms].sort(),
        outages: unavailable,
      },
    };
  };
}

export function attention(input: unknown, sources: string[], asOf: string) {
  return discussionAt(input, asOf)(sources).counts;
}
