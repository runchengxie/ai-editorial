import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";
import {
  appendClaims,
  exportHistory,
  exportReview,
  queryClaims,
} from "../backend/company-events.ts";
import { readSnapshot } from "./research-search.ts";

async function run() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      store: { type: "string" },
      import: { type: "string" },
      id: { type: "string" },
      issuer: { type: "string" },
      kind: { type: "string" },
      query: { type: "string" },
      history: { type: "boolean" },
      "export-history": { type: "boolean" },
      "export-review": { type: "boolean" },
      "as-of": { type: "string" },
    },
  });
  const {
    store,
    import: file,
    "as-of": asOf,
    "export-history": all,
    "export-review": review,
    ...filters
  } = values;
  if (positionals.length || !store || !store.endsWith(".sqlite"))
    throw Error("store");
  if ((file !== undefined || all || review) && Object.keys(values).length !== 2)
    throw Error("unexpected filter");
  if (file !== undefined) {
    const { bytes } = await readSnapshot(file);
    const input = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes),
    );
    const db = new DatabaseSync(store);
    try {
      return appendClaims(db, input);
    } finally {
      db.close();
    }
  }
  const db = new DatabaseSync(store, { readOnly: true });
  try {
    if (all) return exportHistory(db);
    if (review) return exportReview(db);
    return queryClaims(db, { ...filters, asOf });
  } finally {
    db.close();
  }
}

if (import.meta.main) {
  process.umask(0o077);
  try {
    process.stdout.write(JSON.stringify(await run()) + "\n");
  } catch {
    // Validation errors can include private source content and paths.
    console.error(
      "Check --store FILE.sqlite with --import BATCH.json, --export-history, --export-review or query filters. Check permissions, size and version order. See docs/company-events.md.",
    );
    process.exitCode = 1;
  }
}
