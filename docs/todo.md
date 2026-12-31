# Research Desk roadmap

[简体中文](todo.zh-CN.md) · [Local search](research-search.md) · [Operations](magazine.md)

## Can a researcher reconstruct what was known at the cutoff?

- [ ] Replay the [disclosure archive](disclosures.md) offline over 30 consecutive calendar days. Freeze the source list, cutoff, time zone and revision. Count unique items, duplicates, revisions, parse failures and days without receipts by source. Report median and p95 receipt lag only for valid timestamp pairs. State how many pairs qualify. Keep collection and publication paused.
- [ ] Draw up to 100 items by source and event type with a recorded seed, including rejected items. Have two readers independently label product, stage, quantity and date against the original. Record disagreements, adjudication, field precision and recall, missing evidence and the rate of unsupported delivery claims.
- [ ] Interrupt a replay, resume and repeat it. Compare event IDs, versions and evidence references with an uninterrupted run. Require zero duplicates and zero post-cutoff evidence in the historical view. Report offline throughput separately from live uptime.

Does a production announcement prove that a specific model shipped? Start with a company event table whose claims can be checked against contemporaneous records. AI news remains one section. Automated collection and publication stay paused.

[Filings, discussion and review](disclosures.md) · [Collection policy](source-policy.md)

Start with the [offline evidence checks](disclosures.md). The five Blackwell summaries distinguish production statements, samples and system shipments. All five were recorded after 2025-03-01 00:00 UTC. The [20 semiconductor earnings releases](https://github.com/runchengxie/quant-fundamental-research/blob/main/docs/event-study.md) covered ten US companies. None was available in the archive by the first open after publication. Only six had both timestamps and the original file. Delivery coverage and out-of-sample performance remain unknown.

## Current scope

- [x] [Check source rate limits offline](source-policy.md) across redirects, queued requests, metadata and articles. A refused or interrupted read cannot trigger paid rendering. Keep alternate Markdown under the same limits. Pause five BestBlogs bridges and one SEC feed before DNS. Processes sharing one local runtime directory serialize GitHub API and arXiv reads per provider. The arXiv interval is at least three seconds. Cross-machine coordination and automatic robots checks remain open. Collection stays paused.

- [x] [Review company evidence](company-events.md) in the private workbench. Compare visible versions by field, inspect counterevidence and match the history digest to the study input. The browser keeps excerpts and notes local.

- [x] [Export every claim version](company-events.md) for the independent event study. A filtered query can omit a correction. [One filing with two securities](disclosures.md) now counts once. The filing archive owns receipts. The workbench owns claims and counterevidence. Research keeps the sample, calendar and outcomes separate.

- [x] Search authorized local exports by platform and cutoff, flag repeated text and preview overlapping video clips. Identical wording does not establish independence.
- [x] The reader owns bilingual archives, HTML exports and RSS. It cannot read private notes. The checkout moves to research-desk. Data, settings, database markers and services retain ai-editorial. Point JSON clients at the [new endpoint](https://runchengxie.com/research-desk/editions.json).
- [x] A local replay of five manually summarized Blackwell disclosures returned five records without a cutoff and zero as of 2025-03-01 UTC because they were recorded later. This tests filtering only, not historical coverage or extraction quality.

## First release · Verifiable company events

- [x] **E1 · Research Desk.** [The local event ledger](company-events.md) supports stable IDs, field evidence and counterevidence, time precision, deduplication and append-only corrections. The five summaries retain two production statements, one sample shipment, one production-system shipment and one server shipment. Versions missing availability times remain read-only reference material outside historical samples.
- [x] **B1 · Bilibili Research, independent.** Exchange optional files with subtitles, speech and frame text. Preserve video ID, part, timecode and sampling limits. Import twice without doubling counts. Test standalone questions, clip links and missing evidence. Require no platform session or specific model in the engine.
- [ ] **S1 · Independent social adapters.** All four items in one [public RSS snapshot](https://runchengxie.com/research-desk-pages/feed.xml) matched on replay. Reimport added no versions. The [offline handoff](disclosures.md) tracks changes per platform and URL. One link seen in a note and a feed counts once. A removed repost retains its attribution. Synthetic tests cover both caption formats, edits, missing times and outages. Real Zhihu notes and Douyin captions still need authorized exports.
- [x] **E2 · Research Desk after E1.** Index mainland exchange notices and US SEC filings locally. Hong Kong and Japan still require rights, identifier and time zone review. Track ticker validity, aliases and subsidiaries. Test namesakes, renames, amendments and missing bodies. Index reads trigger no downloads or inference.

## Second release · Diligence and research

- [x] **E3 · E1 + E2.** [Report pairing](disclosures.md) found three of five known links in the first sample. In eight additional notices the published process IDs raised the number of known links found from one to four out of seven. Three completed contracts still lacked lot IDs. Keep decisions to leave a lot unawarded distinct from contract outcomes. Candidate selection, acceptance and early termination still rely on synthetic tests.
  - [x] Check [patent applications and grants, vacancies and supply references](disclosures.md) in nine public documents. All three matches and six splits agreed with one reviewer's judgments. Reused project numbers no longer combine different activities.
  - [ ] Have another reviewer label new projects independently and measure missed links. Verify delivery stages against contemporary buyer and supplier records before historical use.
- [x] **E4 · E2 + S1.** Separate attention, independent sources and claim status. Ten copies of a disclosure must add no independent evidence. A correction only affects later versions.
- [x] **P1 · Research Desk Pages after E1.** Build internal timelines, counterevidence and open questions first. Publish only reviewed projections. Test private fields, old versions, stale inputs, bilingual links and RSS. Keep the last successful deployment on failure. A [bilingual preview](https://github.com/runchengxie/research-desk-pages/pull/10) passed locally. No event publication was enabled.
- [ ] **Q1 · Alternative data after E3/E4.** Coordinate with [R3](https://github.com/runchengxie/quant-fundamental-research/blob/main/docs/todo.md). The [timing tools](https://github.com/runchengxie/quant-fundamental-research/pull/71) and [receipt check](https://github.com/runchengxie/quant-fundamental-research/pull/73) use explicit sessions. [Freeze](https://github.com/runchengxie/quant-fundamental-research/pull/90) the planned sample, receipt history and calendar before evaluation. The [annual review](https://github.com/runchengxie/quant-fundamental-research/blob/main/docs/annual-evidence.md) contains 48 claims from 40 reports. None has a verified historical receipt. Measure gaps, revisions and lag for delivery events before testing incremental value on unseen observations. Start with one sector, target ten market-wide years and assess fifteen. Never invent missing vintages.
- [ ] **Q2 · Global market research and backtesting after Q1.** Keep macro first releases, overseas markets and cross-asset prices upstream. Align by release time. Pass timestamped research orders to the engine. The [session controls](https://github.com/runchengxie/global-market-research/pull/143) passed synthetic checks for holidays, suspensions, costs and a one-session delay. The [replay check](https://github.com/runchengxie/global-market-research/pull/145) requires the original calendar, a separate study lock and a report with an exclusive cutoff. All eight synthetic comparisons across SSE and NASDAQ reproduced the prior results. Real replay still needs point-in-time inputs.

## Acceptance sources

Compare NVIDIA’s [2024-05-22](https://investor.nvidia.com/news/press-release-details/2024/NVIDIA-Announces-Financial-Results-for-First-Quarter-Fiscal-2025/), [2024-08-28](https://investor.nvidia.com/news/press-release-details/2024/NVIDIA-Announces-Financial-Results-for-Second-Quarter-Fiscal-2025/), [2024-11-20](https://investor.nvidia.com/news/press-release-details/2024/NVIDIA-Announces-Financial-Results-for-Third-Quarter-Fiscal-2025/), [10-K](https://www.sec.gov/Archives/edgar/data/1045810/000104581025000023/nvda-20250126.htm) and [Dell](https://investors.delltechnologies.com/_assets/_f8845744f4a59f14bbbc72a050268bfe/delltechnologies/db/3595/34516/webcast_transcript/DELL_Q4FY25_Earnings_Transcript.pdf#page=3). The 10-K establishes a shipping quarter, not daily volumes.

## AIHOT fork reading list

On 2026-12-26 ET the [upstream](https://github.com/KKKKhazix/AIHOT/commit/7c87fefbe9b576dad74efbbccf8a69a7207bfd01) showed 2,868 forks. The public list returned 2,864. Of these, 181 default heads were outside upstream main history, including this project. Changes from 33 candidates were sampled to select 14 references. Links pin the reviewed versions. No third-party fork was run.

| Code | Task | Design to evaluate |
| --- | --- | --- |
| [anzchy/VCHOT](https://github.com/anzchy/VCHOT/blob/6e28452e8a060268a77fa0f165a1cfcba299f14f/modules/funding/backend/evidence.ts) | E1 | Attach evidence to each amount, round and date. Retain old values. |
| [lamzw3968/AIHOT-A-Share](https://github.com/lamzw3968/AIHOT-A-Share/blob/c779db15808da30b977de5e83a6b1d92e01ad609/packages/backend/src/events/topic-heat.ts) | E4 | Count source groups and separate attention from verification. |
| [HaKuLaMeTAT/AIHOT](https://github.com/HaKuLaMeTAT/AIHOT/blob/449f4d41cc7cbea13c29ed62989d07e16f2d9377/packages/backend/src/publication/stock-announcements.ts) | E2 | Index filings by market, code and date. Parse separately. |
| [EvanCaoJt/caoqiankan](https://github.com/EvanCaoJt/caoqiankan/blob/ee5dfc43bbd180dc671128bbeb7774cd1eea1c8d/tests/sec-filing-body.test.ts) | E2 | Test accession boundaries, exhibits and missing text. |
| [axiom-wang/AIHOT](https://github.com/axiom-wang/AIHOT/blob/8a355cdbc1ed2f55ae7f361feef762749fccda3a/modules/tender-watch/backend/match.ts) | E3 | Match lots and regions across amendments, cancellations and contracts. |
| [longxiaohai92/AIHOT](https://github.com/longxiaohai92/AIHOT/blob/c2fc8f4382f31c3f864df27d08ee877d94d600d4/modules/watch/tests/watch.standalone.test.ts) | E3 | Separate legal entities, patent stages and analyst views. |
| [xpsmsn/AIHOT](https://github.com/xpsmsn/AIHOT/blob/9db07bb214979761a7a19ddc274e63999b618fe2/packages/backend/src/sources/dates.ts) | S1 | Test missing zones, midnight and DST transitions. |
| [JoeyMa-zh/FinanceHot](https://github.com/JoeyMa-zh/FinanceHot/blob/a15e610efb00178a43b2511ceb6285a93c80da1f/modules/market-today/calendar.ts) | Q2 | Version initial macro releases and revisions. |
| [YiMuYouming/ym-short-term-hot](https://github.com/YiMuYouming/ym-short-term-hot/blob/4f381feab8e8ef1f4d18655bfd0567e2e24de9e6/modules/short-term-radar/web/radar-route.tsx) | P1 | Drill into companies using historical membership. |
| [yy7054wyq5/AIHOT](https://github.com/yy7054wyq5/AIHOT/blob/ea2dcc577b9832341aafad88caf1e668414e1a39/modules/watchlist/lib/relevance.ts) | E2 | Test product aliases and false company matches. |
| [lvchenyang/AIHOT](https://github.com/lvchenyang/AIHOT/blob/92d3041225ccfc6df4c119b5064bff47dc1a663c/tests/vision-body.test.ts) | B1 | Retain table headers, units and image anchors. |
| [accelizero/AIHOT](https://github.com/accelizero/AIHOT/blob/7de279024a448b460ef75ef0ec42b301f2821346/scripts/youtube_asr_sync.py) | B1 | Separate transcription and test idempotent import. |
| [duguwuji/rfidhot](https://github.com/duguwuji/rfidhot/blob/6353d3e074b713e9f1bfe36554aa92c4dfafdafb/tests/sources.test.ts) | S1 | Check coverage with old and new source layouts. |
| [HoraceLuBFA/FilmTechNews](https://github.com/HoraceLuBFA/FilmTechNews/blob/80bf4378484ba26c94f1910a1027f9ea538f96fc/apps/api/src/routes/feeds.ts) | P1 | Summarize weekly changes, withdrawals and open questions. |

## Other open-source projects

Design references only. Check licenses, data rights and operating cost before adoption. Compare with existing methods on identical inputs.

| Project | Task | Trial |
| --- | --- | --- |
| [dgunning/edgartools](https://github.com/dgunning/edgartools) | E2 | Check SEC exhibits, XBRL units and amendments. |
| [DIYgod/RSSHub](https://github.com/DIYgod/RSSHub) | S1 | Isolate feed adapters and distinguish outages from empty days. |
| [zotero/translators](https://github.com/zotero/translators) | S1 | Separate page detection, extraction and fixture tests. |
| [docling-project/docling](https://github.com/docling-project/docling) | E1 | Test multi-page tables and page anchors. |
| [opensanctions/nomenklatura](https://github.com/opensanctions/nomenklatura) | E2 | Review entity merges, splits and human decisions. |
| [ICIJ/datashare](https://github.com/ICIJ/datashare) | E1 | Compare full-text hits with original context. |
| [openbq-org/OpenBB](https://github.com/openbq-org/OpenBB) | Q1 | Compare provider definitions of the same measure. |
| [dagster-io/dagster](https://github.com/dagster-io/dagster) | Q1 | Prototype partition replay and lineage with manifests first. |
