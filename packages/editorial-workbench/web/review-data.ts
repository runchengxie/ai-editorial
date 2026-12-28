import { z } from "zod";
import {
  canonical,
  historyEntry,
  matchesClaim,
  maxReviewRows,
  revision,
  stamp,
  type Revision,
} from "../shared/claims.ts";
import { normalize } from "../shared/materials.ts";

const snapshot = z.strictObject({
  schema: z.literal("company-events.review.v1"),
  history_sha256: z.string().regex(/^[a-f0-9]{64}$/),
  // Bound the number of rows before validating each nested evidence array.
  claims: z.array(z.unknown()).max(maxReviewRows).pipe(z.array(revision)),
});

async function digest(text: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

type Entry = ReturnType<typeof historyEntry>;
export type Version = Revision & Pick<Entry, "available" | "disputed_fields" | "sha256">;
export type Claim = { current: Version; versions: Version[] };

export async function parseReview(input: unknown) {
  const { claims, history_sha256 } = snapshot.parse(input);
  const entries = await Promise.all(
    claims.map(async (row) => {
      const body = canonical(row);
      if (body !== JSON.stringify(row)) throw Error("noncanonical revision");
      return historyEntry(row, await digest(body));
    }),
  );
  if ((await digest(JSON.stringify(entries))) !== history_sha256) throw Error("snapshot changed");

  let id = "",
    version = 0,
    at = -Infinity,
    since = -Infinity;
  const versions = claims.map((row, i) => {
    const { available, disputed_fields, sha256 } = entries[i]!;
    if (row.id !== id) {
      if (row.id < id) throw Error("unordered claims");
      id = row.id;
      version = 0;
      at = since = -Infinity;
    }
    if (
      row.version !== ++version ||
      (available && Date.parse(available) <= at) ||
      (row.effective && Date.parse(row.effective) < since)
    )
      throw Error("invalid sequence");
    if (available) at = Date.parse(available);
    if (row.effective) since = Date.parse(row.effective);
    return { ...row, available, disputed_fields, sha256 };
  });
  return { versions, history_sha256 };
}

export function visibleClaims(
  versions: Version[],
  filter: { asOf?: string; issuer?: string; query?: string; kind?: string },
) {
  const cutoff = filter.asOf === undefined ? null : Date.parse(stamp.parse(filter.asOf));
  const grouped = new Map<string, Claim>();
  for (const row of versions) {
    if (cutoff !== null && (!row.available || Date.parse(row.available) > cutoff)) continue;
    const claim = grouped.get(row.id) ?? { current: row, versions: [] as Version[] };
    claim.versions.push(row);
    claim.current = row;
    grouped.set(row.id, claim);
  }
  // Only search the visible head. Earlier names cannot revive a superseded claim.
  const q = normalize(filter.query ?? "");
  return [...grouped.values()].filter(
    ({ current: row }) =>
      (!filter.issuer || row.issuer === filter.issuer) &&
      (!filter.kind || row.kind === filter.kind) &&
      (normalize(row.id).includes(q) || matchesClaim(row, q)),
  );
}
