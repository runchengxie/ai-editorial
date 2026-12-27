import assert from "node:assert/strict";
import { test } from "node:test";
import {
  appendNote,
  maxNotes,
  parseMaterial,
  repeated,
  search,
  sourceNote,
  timeline,
} from "../shared/materials.ts";

const spoken = {
  input: "unpublished-file.wav",
  source: "asr",
  metadata: {
    bv: "BV0123456789",
    part: 2,
    url: "https://example.org/?token=secret",
  },
  segments: [{ start_ms: 2100, end_ms: 5900, text: "testing the prototype" }],
  frames: [
    {
      at_ms: 3000,
      file: "/private/path/image.png",
      ocr: [{ text: "Trial" }, { text: "1" }],
    },
    { at_ms: 8000, ocr: [{ text: "next scene" }] },
  ],
  sample_limit_reached: true,
};
const note = {
  platform: "other",
  source: "https://example.org/item/2?token=secret#fragment",
  published: "2026-03-02T01:00:00Z",
  first_seen: "2026-03-02T09:05:00+08:00",
  segments: [
    { start_ms: null, end_ms: null, text: "ＴESTING   the prototype" },
  ],
};

test("source clocks stay separate and search keeps overlapping frame or speech context", () => {
  const a = parseMaterial(spoken, "a");
  const b = parseMaterial(note, "b");
  assert.equal(a.source, "BV0123456789?p=2");
  assert.equal(a.truncated, true);
  for (const query of ["trial 1", "prototype"]) {
    assert.deepEqual(
      search(a.clips, query).map((c) => c.kind),
      ["asr", "ocr"],
    );
  }
  assert.equal(timeline(a.clips[0]), "00:00:02.100–00:00:05.900");
  assert.equal(timeline(a.clips[1]), "00:00:03.000");
  assert.equal(timeline(b.clips[0]), "");
  assert.deepEqual(repeated([a, b]), new Set(["testing the prototype"]));
  assert.deepEqual(repeated([a, a]), new Set());
  assert.equal(search(b.clips, "trial").length, 0);
  assert.equal(search(b.clips, "Testing").length, 1);
  assert.equal(b.source, "other · https://example.org/item/2");
  assert.equal(b.seen, note.first_seen);
  assert.equal(b.published, note.published);
  assert.doesNotMatch(
    JSON.stringify([a, b]),
    /token|fragment|unpublished|private/,
  );
});

test("a note is explicit, bounded and points back to the source without inventing timing", () => {
  const d = parseMaterial(note, "123");
  const line = sourceNote(d, d.clips[0]);
  assert.match(line, /sha256=123.*note.*published=.*first_seen=/);
  assert.doesNotMatch(line, /00:00:00\.000/);
  const result = appendNote("Keep this", line);
  assert.equal(result, "Keep this\n" + line);
  assert.equal(appendNote(result!, line), null);
  assert.equal(appendNote("x".repeat(maxNotes), line), null);
  const video = parseMaterial(
    { ...spoken, source: "subtitle", metadata: undefined },
    "f",
  );
  assert.equal(video.source, "");
  assert.match(sourceNote(video, video.clips[0]), /subtitle.*00:00:02.100/);
  const image = parseMaterial(
    { source: "frames", segments: [], frames: spoken.frames },
    "o",
  );
  assert.equal(image.clips.length, 2);
});

test("malformed and mixed records do not silently become trusted clips", () => {
  const timed = (start_ms: number, end_ms: number) => ({
    start_ms,
    end_ms,
    text: "caption",
  });
  for (const data of [
    {},
    { ...spoken, source: "frames" },
    { ...spoken, segments: [timed(4, 3)] },
    { ...spoken, segments: [timed(3, 6), timed(2, 5)] },
    { ...spoken, segments: [timed(-1, 0)] },
    { ...spoken, frames: [{ at_ms: 2.2, ocr: [] }] },
    {
      ...spoken,
      segments: [
        timed(Number.MAX_SAFE_INTEGER + 1, Number.MAX_SAFE_INTEGER + 1),
      ],
    },
    { ...spoken, segments: [], frames: [{ at_ms: 1, ocr: [] }] },
    { ...note, first_seen: "2026-03-02T08:00:00+08:00" },
    { ...note, published: "2026-03-02" },
    { ...note, source: "file:///private/notes.txt" },
    { ...note, source: "https://me:pass@example.org/file" },
    { ...note, segments: [...note.segments, timed(1, 2)] },
    { ...note, segments: [{ start_ms: 1, end_ms: null, text: "caption" }] },
    { ...note, segments: [{ start_ms: null, end_ms: null, text: "  " }] },
    { ...note, segments: Array(5001).fill(timed(1, 2)) },
  ])
    assert.throws(() => parseMaterial(data, "bad"));
  assert.equal(
    parseMaterial({ ...note, segments: [timed(1, 2)] }, "c").clips[0].kind,
    "excerpt",
  );
});
