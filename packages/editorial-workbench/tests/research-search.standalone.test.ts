import { test } from "node:test";
import assert from "node:assert/strict";
import { researchSearch } from "../scripts/research-search.ts";

const snapshot = (obj: unknown) => ({
  bytes: Buffer.from(JSON.stringify(obj)),
});
const query = "pilot";
const video = snapshot({
  source: "subtitle",
  metadata: { bv: "BV1234567890", part: 2 },
  segments: [{ start_ms: 1000, end_ms: 2000, text: "Pilot only" }],
  frames: [
    { at_ms: 1550, ocr: [{ text: "No contract" }] },
    { at_ms: 2200, ocr: [{ text: "Unrelated" }] },
  ],
});
const note = {
  platform: "zhihu",
  source: "https://example.org/post?private=1",
  published: "2026-01-01T09:00:00+08:00",
  first_seen: "2026-01-01T09:10:00+08:00",
  segments: [{ text: "ＰＩＬＯＴ  only", start_ms: null, end_ms: null }],
};
const later = snapshot({
  ...note,
  platform: "douyin",
  first_seen: "2026-01-02T00:00:00Z",
});

test("search both exports, retain nearby OCR, collapse identical files and flag repeats", () => {
  const { results } = researchSearch([snapshot(note), video, video], { query });
  assert.equal(results.length, 2);
  assert.ok(results[0].clips[0].repeated);
  assert.equal(results[0].source, "zhihu · https://example.org/post");
  assert.equal(results[1].source, "BV1234567890?p=2");
  assert.deepEqual(
    results[1].clips.map((c) => [c.kind, c.match, c.repeated]),
    [
      ["subtitle", true, true],
      ["ocr", false, false],
    ],
  );
  assert.equal(results[1].clips[1].timecode, "00:00:01.550");
});
test("publication alone is insufficient and future repetitions do not affect the result", () => {
  const files = [snapshot(note), later, video];
  assert.deepEqual(
    researchSearch(files, { query, asOf: "2026-01-01T01:09:59Z" }).results,
    [],
  );
  const filter = { query, asOf: "2026-01-01T01:10:00Z" };
  const current = researchSearch(files, filter);
  assert.deepEqual(current, researchSearch([snapshot(note)], filter));
  assert.equal(current.results[0].clips[0].repeated, false);
  assert.equal(
    researchSearch(files, { query, asOf: "2026-01-02T00:00:00Z" }).results
      .length,
    2,
  );
});
test("platform filter precedes overlap detection and bad inputs fail closed", () => {
  const files = [snapshot(note), video];
  const result = researchSearch(files, { query, platforms: ["bilibili"] });
  assert.equal(result.results.length, 1);
  assert.equal(result.results[0].clips[0].repeated, false);
  assert.throws(() =>
    researchSearch(files, { query, asOf: "2026-01-01T10:00" }),
  );
  assert.throws(() => researchSearch(files, { query: "   " }));
  assert.throws(() =>
    researchSearch([snapshot({ ...note, first_seen: "2025-01-01T00:00Z" })], {
      query,
    }),
  );
  assert.throws(() => researchSearch([snapshot({ unexpected: 1 })], { query }));
});
