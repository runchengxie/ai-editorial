# Search sources for investment research

[简体中文](research-search.zh-CN.md) · [Accepted exports](local-materials.md)

Did the supplier ship a product or only send samples for customer validation? Search the wording, replay the clip and compare it with the customer's disclosure. A repost may repeat the same claim. Keep the distinction between validation and production in your research notes.

## Run locally

After [setup](editorial-setup.md), use Node 24. Store only the two synthetic JSON examples from [local materials](local-materials.md) in the directory below. Run from the repository root.

```sh
exports_dir="$DATA_ROOT/ai-editorial/examples"
script=packages/editorial-workbench/scripts/research-search.ts
node "$script" --query validation -- "$exports_dir"/*.json
node "$script" --query validation --as-of 2026-06-06T09:06:00+08:00 -- "$exports_dir"/*.json
```

The first query finds a subtitle and a note with matching wording, plus frame text at 9.1 seconds. The second returns only the note. Move the cutoff back one minute to get no results. Both publication and first observation must be known and no later than the cutoff. Playback times alone do not qualify. Repeat `--platform` to include multiple platform IDs.

Supply 1–64 authorized UTF-8 JSON files, each up to 2 MiB. A malformed input fails the batch. The command reads local files only. Keep the output private because it contains excerpts. The browser comparison panel still accepts four files at a time.

In `research-search.v1`, identical files appear once by SHA-256. Within the filtered set, `repeated` flags normalized text in another file. Check whether the sources are independent. A clip with `match: false` supplies overlapping context from the same recording. Check `sample_limit_reached` before inferring that a topic was absent.

## Where each tool fits

After reviewing a hit, use `/admin/company-evidence` with a [private review export](company-events.md). The cutoffs answer different questions. Search checks when a document was observed. The event ledger waits for the revision and every cited source, including counterevidence.

[Bilibili Research](https://github.com/runchengxie/bilibili-research/tree/bc840d2baf2ed475d9c29a1f1505c9cb80dfa3d1) remains an independent producer of media evidence. Its optional file export lets the workbench consume subtitles, speech transcripts and frame text without a platform session. Other producers can supply normalized social posts. Research Desk handles cross-source checks. The AI news publication keeps its existing scope.

Record reviewed excerpts in [company events](company-events.md) with support and counterevidence for each field. Append corrections and retain the original files separately. Use the [local filing index and source review](disclosures.md) for entity checks. Before a [historical study](https://github.com/runchengxie/quant-fundamental-research/blob/main/docs/event-study.md), verify the original receipt and exchange calendar. Search hits alone cannot establish timely availability.
