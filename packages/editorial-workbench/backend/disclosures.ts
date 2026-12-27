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
const stage = z.enum([
  "tender",
  "candidate",
  "award",
  "contract",
  "acceptance",
  "termination",
  "patent_application",
  "patent_grant",
  "hiring",
  "supply",
]);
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
  const visible = new Map<string, Filing>();
  for (const f of filings) {
    if (Date.parse(f.seen) > until || (!f.published && opts.asOf !== undefined))
      continue;
    const prior = visible.get(f.id);
    if (prior && JSON.stringify(prior) !== JSON.stringify(f))
      throw Error("reused filing id");
    visible.set(f.id, f);
  }
  const rows = [];
  for (const f of visible.values()) {
    if (
      (opts.market && opts.market !== f.market) ||
      (opts.code && opts.code !== f.code) ||
      (opts.issuer && opts.issuer !== f.issuer) ||
      (from && f.day < from) ||
      (to && f.day > to)
    )
      continue;
    const identities = entities.filter(
      (e) =>
        e.market === f.market &&
        e.code === f.code &&
        e.from <= f.day &&
        (!e.to || e.to >= f.day) &&
        Date.parse(e.seen) <= until,
    );
    const match =
      identities.length === 1 && identities[0].issuer === f.issuer
        ? identities[0]
        : null;
    if (
      opts.name &&
      !match?.aliases.some((a) => normalize(a) === normalize(opts.name!))
    )
      continue;
    if (opts.parent && match?.parent !== opts.parent) continue;
    const previous = f.amends ? visible.get(f.amends) : null;
    const linked =
      previous &&
      previous.issuer === f.issuer &&
      previous.market === f.market &&
      previous.id !== f.id &&
      previous.day <= f.day;
    rows.push({
      ...f,
      identity: match,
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
    if (!row.identity || !s || (s.type === "project" && !s.lot)) {
      unknown.push(row.id);
      continue;
    }
    const id = JSON.stringify([
      row.issuer,
      s.type,
      ...(s.type === "project" ? [s.region, s.project, s.lot] : [s.deal]),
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
  published: stamp.nullable(),
  first_seen: stamp,
  deleted: z.boolean(),
});
export function attention(input: unknown, sources: string[], asOf: string) {
  const { records, outages } = z
    .object({
      schema: z.literal("social-snapshots.v1"),
      records: z.array(post),
      outages: z.array(z.object({ first_seen: stamp })),
    })
    .parse(input);
  const end = Date.parse(stamp.parse(asOf));
  const latest = new Map<string, z.infer<typeof post>>();
  for (const p of records) {
    if (Date.parse(p.first_seen) > end || (!p.deleted && !p.published))
      continue;
    if (p.published && Date.parse(p.published) > Date.parse(p.first_seen))
      throw Error("invalid time");
    const old = latest.get(p.source);
    if (
      old &&
      old.version === p.version &&
      JSON.stringify(old) !== JSON.stringify(p)
    )
      throw Error("conflict");
    if (!old || old.version < p.version) latest.set(p.source, p);
  }
  // An archived E1 citation exists even if the social export omits the
  // original. Resolve attribution once per node. Cycles have no known root.
  const resolved = new Map<string, string | null>();
  function root(source: string) {
    let at = source;
    const path = new Set<string>();
    while (!resolved.has(at)) {
      if (path.has(at)) {
        resolved.set(at, null);
        break;
      }
      path.add(at);
      const origin = latest.get(at)?.origin;
      if (!origin) {
        resolved.set(at, at);
        break;
      }
      at = origin;
    }
    const result = resolved.get(at)!;
    for (const node of path) resolved.set(node, result);
    return result;
  }
  const roots = new Set(sources.map(root).filter((r) => r !== null));
  const posts = [...latest.values()].filter((p) => {
    if (p.deleted || !p.published) return false;
    const origin = root(p.source);
    return origin !== null && roots.has(origin);
  });
  return {
    independent_sources: roots.size,
    mentions: posts.length,
    platforms: [...new Set(posts.map((p) => p.platform))].sort(),
    outages: outages.filter((o) => Date.parse(o.first_seen) <= end).length,
  };
}
