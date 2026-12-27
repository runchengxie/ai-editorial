import { parseArgs } from "node:util";
import { DatabaseSync } from "node:sqlite";
import { readSnapshot } from "./research-search.ts";
import { disclosures, diligence } from "../backend/disclosures.ts";
import { reportPairs } from "../backend/report-pairs.ts";
import { timeline, projection } from "../backend/company-review.ts";

async function read(file: string) {
  const { bytes } = await readSnapshot(file);
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}
async function run() {
  const option = { type: "string" } as const;
  const { values: v } = parseArgs({
    options: {
      catalog: option,
      pairs: option,
      reports: option,
      store: option,
      social: option,
      review: option,
      issuer: option,
      market: option,
      name: option,
      parent: option,
      from: option,
      to: option,
      code: option,
      "as-of": option,
    },
  });
  const {
    "as-of": asOf,
    catalog,
    pairs,
    reports,
    store,
    social,
    review,
    ...filter
  } = v;
  if (reports !== undefined) {
    if (Object.keys(v).some((k) => k !== "reports" && k !== "pairs"))
      throw Error();
    return reportPairs(
      await read(reports),
      pairs === undefined ? [] : await read(pairs),
    );
  }
  if (!store) {
    if (!catalog || review || social) throw Error();
    const filings = disclosures(await read(catalog), { asOf, ...filter });
    return {
      schema: "filing-index.v1",
      filings,
      diligence: diligence(
        filings,
        pairs === undefined ? [] : await read(pairs),
      ),
    };
  }
  if (pairs !== undefined) throw Error();
  const db = new DatabaseSync(store, { readOnly: true });
  try {
    if (review && Object.keys(v).length === 2)
      return projection(db, await read(review));
    if (
      !catalog ||
      !social ||
      !filter.issuer ||
      !asOf ||
      Object.keys(v).length !== 5
    )
      throw Error();
    return timeline(
      db,
      await read(catalog),
      await read(social),
      filter.issuer,
      asOf,
    );
  } finally {
    db.close();
  }
}
try {
  console.log(JSON.stringify(await run()));
} catch {
  console.error(
    "Check local files, review, filters and cutoff in docs/disclosures.md.",
  );
  process.exitCode = 1;
}
