import { z } from "zod";

export const maxNotes = 20_000;
export const maxFiles = 4;
export const maxBytes = 2 * 1024 * 1024;
const limit = 5000;
const ms = z.int().nonnegative();
const text = z
  .string()
  .trim()
  .min(1)
  .max(maxNotes)
  .refine((v) => !v.includes("\0"));
const cue = z.object({ start_ms: ms, end_ms: ms, text });
const paper = z.object({ start_ms: z.null(), end_ms: z.null(), text });
const frame = z.object({
  at_ms: ms,
  ocr: z.array(z.object({ text })).max(256),
});
const stamp = z.iso.datetime({ offset: true });
const localVideo = z.object({
  source: z.enum(["subtitle", "asr", "frames"]),
  metadata: z
    .object({
      bv: z.string().regex(/^BV[a-z0-9]{10}$/i),
      part: z.int().positive().optional(),
    })
    .optional(),
  segments: z.array(cue).max(limit),
  frames: z.array(frame).max(limit).default([]),
  sample_limit_reached: z.boolean().optional(),
});
const social = z.object({
  platform: z.string().regex(/^[a-z0-9-]{1,40}$/),
  source: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .regex(/^[^\r\n\0]+$/),
  published: stamp,
  first_seen: stamp,
  segments: z.union([z.array(cue).min(1).max(limit), z.tuple([paper])]),
});

type Cue = z.infer<typeof cue> | z.infer<typeof paper>;
export type Clip = Cue & {
  kind: "subtitle" | "asr" | "ocr" | "excerpt" | "note";
};
export type Material = {
  id: string;
  source: string;
  published?: string;
  seen?: string;
  truncated?: boolean;
  clips: Clip[];
};

export function timeline(c: Clip): string {
  const at = (v: number) => {
    const pad = (n: number, width = 2) => String(n).padStart(width, "0");
    return (
      [
        Math.floor(v / 3600000),
        Math.floor(v / 60000) % 60,
        Math.floor(v / 1000) % 60,
      ]
        .map((n) => pad(n))
        .join(":") +
      "." +
      pad(v % 1000, 3)
    );
  };
  if (c.start_ms === null) return "";
  return c.start_ms === c.end_ms
    ? at(c.start_ms)
    : at(c.start_ms) + "–" + at(c.end_ms);
}

// Only keep an inert reference. The preview has no network or file-path resolver.
function reference(s: string) {
  if (/^https?:\/\//i.test(s)) {
    const url = new URL(s);
    if (url.username || url.password) throw Error("credentials");
    return url.origin + url.pathname;
  }
  if (/[:/\\]/.test(s)) throw Error("expected a label or public URL");
  return s;
}

function segments(rows: Cue[], kind: Clip["kind"]): Clip[] {
  return rows.map((c, i) => {
    if (
      c.start_ms !== null &&
      (c.end_ms < c.start_ms || c.start_ms < (rows[i - 1]?.start_ms ?? 0))
    )
      throw Error("invalid interval");
    return { ...c, kind };
  });
}

export function parseMaterial(data: unknown, id: string): Material {
  if (data && typeof data === "object" && "platform" in data) {
    const d = social.parse(data);
    if (Date.parse(d.first_seen) < Date.parse(d.published))
      throw Error("observation before publication");
    return {
      id,
      source: d.platform + " · " + reference(d.source),
      published: d.published,
      seen: d.first_seen,
      clips: segments(
        d.segments,
        d.segments[0].start_ms === null ? "note" : "excerpt",
      ),
    };
  }
  const d = localVideo.parse(data);
  if (d.source === "frames" && d.segments.length)
    throw Error("unexpected cues");
  const clips = d.source === "frames" ? [] : segments(d.segments, d.source);
  for (const f of d.frames) {
    if (!f.ocr.length) continue;
    clips.push({
      kind: "ocr",
      start_ms: f.at_ms,
      end_ms: f.at_ms,
      text: text.parse(f.ocr.map((line) => line.text).join(" ")),
    });
  }
  if (!clips.length || clips.length > limit)
    throw Error("no usable text or too many excerpts");
  clips.sort((a, b) => a.start_ms! - b.start_ms!);
  const m = d.metadata;
  const source = m ? m.bv + ((m.part ?? 1) > 1 ? "?p=" + m.part : "") : "";
  return { id, source, clips, truncated: d.sample_limit_reached };
}

export function normalize(s: string) {
  return s.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
}

// Exact repeats across files can be reposts. They are not independent confirmations.
export function repeated(materials: Material[]) {
  const owner = new Map<string, string>();
  const overlap = new Set<string>();
  for (const d of materials)
    for (const c of d.clips) {
      const key = normalize(c.text);
      if (owner.has(key) && owner.get(key) !== d.id) overlap.add(key);
      owner.set(key, d.id);
    }
  return overlap;
}

// Match on each file's own clock. OCR inside a matching subtitle or speech chunk
// remains visible even when its wording differs from the query.
export function search(clips: Clip[], query: string) {
  const key = normalize(query);
  if (!key) return clips;
  const hits = clips.filter((c) => normalize(c.text).includes(key));
  const selected = new Set(hits);
  let pos = 0;
  for (const c of clips) {
    if (c.start_ms === null) continue;
    while (pos < hits.length && hits[pos].end_ms! < c.start_ms) pos++;
    if (pos < hits.length && hits[pos].start_ms! <= c.end_ms) selected.add(c);
  }
  return clips.filter((c) => selected.has(c));
}

export function sourceNote(d: Material, c: Clip) {
  const parts = [d.source, "sha256=" + d.id, c.kind, timeline(c)];
  if (d.published)
    parts.push("published=" + d.published, "first_seen=" + d.seen);
  return "[" + parts.filter(Boolean).join(" | ") + "] " + c.text;
}

export function appendNote(notes: string, line: string) {
  const next = notes + (notes ? "\n" : "") + line;
  if (next.length > maxNotes || notes.includes(line)) return null;
  return next;
}
