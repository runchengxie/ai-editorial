// Opt-in offline contract test against a trusted S1 checkout. No social account is required.
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { test } from "node:test";
import { attention } from "../backend/disclosures.ts";

test("replay the offline S1 producer's note, RSS observation and subtitle versions", (t) => {
  const checkout = process.env.SOCIAL_MEDIA_RESEARCH_CHECKOUT;
  assert.ok(
    checkout && isAbsolute(checkout),
    "Set SOCIAL_MEDIA_RESEARCH_CHECKOUT to the trusted S1 checkout",
  );
  const dir = mkdtempSync(join(tmpdir(), "social-handoff-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const source = "https://example.org/article";
  const clip = "https://example.org/clip";
  const date = (day: number) => `2026-01-0${day}T00:00:00Z`;
  const file = (key: string, value: string) => writeFileSync(join(dir, key), value);
  file("first.txt", "Customer trial");
  file("second.txt", "Customer trial extended");
  file("captions.srt", "1\n00:00:01,000 --> 00:00:02,000\nSample");
  file("unknown.vtt", "WEBVTT\n\n00:00:03.000 --> 00:00:04.500\nNo publication date");
  file(
    "feed.xml",
    `<rss><channel><item><title>Trial</title><link>${source}</link><pubDate>Fri, 02 Jan 2026 08:00:00 +0800</pubDate></item></channel></rss>`,
  );
  const note = {
    platform: "zhihu",
    source,
    file: "first.txt",
    published: date(2),
    first_seen: date(2),
  };
  const feed = {
    platform: "rss",
    source: "https://example.org/feed",
    file: "feed.xml",
    first_seen: "2026-01-02T08:00:00+08:00",
  };
  const video = {
    platform: "douyin",
    source: clip,
    origin: source,
    file: "captions.srt",
    published: date(2),
    first_seen: date(3),
  };
  const rows = [
    note,
    feed,
    feed,
    { ...note, file: "second.txt", first_seen: date(3) },
    video,
    { ...video, source: "https://example.org/undated", file: "unknown.vtt", published: null },
    { ...feed, file: "missing.xml", first_seen: date(3) },
    { platform: "douyin", source: clip, deleted: true, first_seen: date(4) },
  ];
  file("manifest.json", JSON.stringify(rows));
  const packet = JSON.parse(
    execFileSync(
      process.env.PYTHON || "python3",
      ["-B", join(checkout, "snapshots.py"), join(dir, "manifest.json")],
      { cwd: checkout, encoding: "utf8" },
    ),
  );
  assert.equal(packet.records.length, 6);
  assert.equal(packet.records[3].segments[0].start_ms, 1000);
  assert.equal(packet.records[4].segments[0].end_ms, 4500);
  for (const [i, mentions] of [0, 1, 2, 1].entries()) {
    const result = attention(packet, [source], date(i + 1));
    assert.equal(result.mentions, mentions);
    assert.equal(result.independent_sources, 1);
    assert.equal(result.outages, i >= 2 ? 1 : 0);
  }
  const last = attention(packet, [source, clip], date(4));
  assert.equal(last.independent_sources, 1);
  assert.deepEqual(last.platforms, ["rss", "zhihu"]);
});
