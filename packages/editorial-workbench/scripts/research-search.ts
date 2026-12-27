import { createHash } from "node:crypto";
import { open } from "node:fs/promises";
import { parseArgs } from "node:util";
import { z } from "zod";
import {
  maxBytes,
  normalize,
  parseMaterial,
  repeated,
  search,
  timeline,
} from "../shared/materials.ts";

// Only consume exported snapshots. The producer and its login or ASR model
// are deliberately absent from this offline consumer.
const stamp = z.iso
  .datetime({ offset: true })
  .refine((value) => Number.isFinite(Date.parse(value)));
const label = z.string().regex(/^[a-z0-9-]{1,40}$/);
type Snapshot = { bytes: Uint8Array };
type Filter = { query: string; asOf?: string; platforms?: string[] };

export function researchSearch(files: Snapshot[], filter: Filter) {
  const query = normalize(filter.query);
  if (!query || files.length < 1 || files.length > 64)
    throw Error("expected a query and 1–64 exports");
  const cutoff =
    filter.asOf === undefined
      ? undefined
      : Date.parse(stamp.parse(filter.asOf));
  const platforms = new Set(
    filter.platforms?.map((value) => label.parse(value)),
  );
  const unique = new Set<string>();
  const materials = [];
  for (const { bytes } of files) {
    if (bytes.byteLength > maxBytes) throw Error("export too large");
    const id = createHash("sha256").update(bytes).digest("hex");
    if (unique.has(id)) continue;
    unique.add(id);
    const raw = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes),
    );
    const material = parseMaterial(raw, id);
    const platform: string = raw.platform ?? "bilibili";
    if (platforms.size && !platforms.has(platform)) continue;
    // Media offsets are positions inside a recording, never availability times.
    if (
      cutoff !== undefined &&
      (!stamp.safeParse(material.seen).success ||
        !stamp.safeParse(material.published).success ||
        Date.parse(material.published!) > cutoff ||
        Date.parse(material.seen!) > cutoff)
    )
      continue;
    materials.push({ ...material, platform });
  }
  // A later repost must not mark an earlier passage as repeated.
  const overlaps = repeated(materials);
  const results = materials.flatMap((material) => {
    const clips = search(material.clips, query).map((clip) => ({
      kind: clip.kind,
      timecode: timeline(clip) || null,
      text: clip.text,
      match: normalize(clip.text).includes(query),
      repeated: overlaps.has(normalize(clip.text)),
    }));
    if (!clips.length) return [];
    return [
      {
        platform: material.platform,
        source: material.source || null,
        sha256: material.id,
        published: material.published ?? null,
        first_seen: material.seen ?? null,
        sample_limit_reached: material.truncated ?? null,
        clips,
      },
    ];
  });
  return {
    schema: "research-search.v1",
    query: filter.query,
    as_of: filter.asOf ?? null,
    results,
  };
}

export async function readSnapshot(path: string) {
  const file = await open(path, "r");
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > maxBytes)
      throw Error("expected a regular export");
    const bytes = await file.readFile();
    if (bytes.byteLength !== stat.size)
      throw Error("export changed during read");
    return { bytes };
  } finally {
    await file.close();
  }
}

if (import.meta.main) {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        query: { type: "string" },
        "as-of": { type: "string" },
        platform: { type: "string", multiple: true },
      },
    });
    if (!values.query || !positionals.length || positionals.length > 64)
      throw Error("arguments");
    const files = [];
    for (const path of positionals) files.push(await readSnapshot(path));
    const result = researchSearch(files, {
      query: values.query,
      asOf: values["as-of"],
      platforms: values.platform,
    });
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch {
    // Never print untrusted excerpts, private paths or source parameters on failure.
    console.error(
      "Check --query TEXT [--as-of ISO_TIMESTAMP] [--platform NAME] and 1–64 valid local JSON exports (2 MiB each).",
    );
    process.exitCode = 1;
  }
}
