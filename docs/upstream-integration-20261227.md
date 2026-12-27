# AIHOT integration, 27 December 2026

[简体中文](upstream-integration-20261227.zh-CN.md) · [Previous integration](upstream-integration-20261123.md) · [Local setup](editorial-setup.md)

The merge preserves the [267 upstream commits](https://github.com/KKKKhazix/AIHOT/compare/a1fbcb4...5a0aaa3e5643df217e874caef4dd9d41355ae72b) after `a1fbcb4` through [`5a0aaa3`](https://github.com/KKKKhazix/AIHOT/commit/5a0aaa3e5643df217e874caef4dd9d41355ae72b). The fork started at [`788587c`](https://github.com/runchengxie/research-desk/commit/788587c3a09a4f17a9fd8069e1c84c03786d00d9). The first merge integrated 266 commits through `68ac925`. The next one moved the topic catalog reader and refined how company names and products are matched. The catalog remains under `configs/industry/`.

## What changes locally

- The dynamic web process serves the built React Router application through Fastify. The API runs separately. Start both on loopback as described in [setup](editorial-setup.md). SSR uses HTTP and has no database or provider access. Sign in at `/admin/login` to use `/admin/editorial`. Neither the admin HTML nor its navigation data can enter a shared cache.
- Search, grouping, topic matching and conditional list reads use the updated engine. Reader heat does not verify a company claim. The [research ledger](todo.md), local evidence files, historical cutoffs and reviewed public projection are independent of engine topic membership. The 86-source catalog and the separate static publication workflow are unchanged.
- Keep date-ranked issue numbers so backfills do not collide with older reports. Retain password sessions, expire only sessions past their lifetime, and keep the editorial history as structured revisions. A legacy material parser import still resolves for archived local evaluations.
- Review the [source policy](source-policy.md) before network access. The WeChat provider no longer polls. The GitHub queue observes cooldowns even on a conditional 304. Unknown paid outcomes require a manual decision. The default configuration does not enable collection, paid models or publishing. No upstream deployment scripts or scheduled publishing workflows were adopted.

## Database and checks

Keep a verified backup and capture the existing index definitions before any authorized upgrade. The 68 new SQL files include 22 concurrent index drops and changes to table maintenance settings. Existing migrations remain byte-identical. Reverting the application alone will not restore dropped indexes. Rehearse restoration and compare query plans on a disposable copy before production use. This integration does not apply a production migration.

A local PostgreSQL 18.7 upgrade from the fork base retained all 101 migration records, reached 169 and stayed there on a repeat run. All indexes were valid. The comparison included the 86 source rows, a synthetic article and editorial topic, two backfilled reports and an unresolved paid receipt. The check measured preservation on these inputs, not production load or latency.

The upgrade removed 14 of the 112 existing indexes and added 23. Eight other drop statements targeted indexes already absent in this fixture. Restoring the pre-upgrade backup into a separate database recovered all 112 definitions, the 101 migration records and the same sample data. The old migrator then ran successfully.

Opening a large search index now reads SQLite metadata as arrays with numeric visibility and channel flags. This reduces temporary allocations without changing the index format. The [reader test](../tests/search-index-memory.standalone.test.ts) keeps the 30 MiB limit on peak RSS growth and checks channel, category and publication time after reopening.

Use the [repository checks](../AGENTS.md) on the combined revision. The browser suite starts the real web listener against an isolated API. The offline research replay additionally checks the five read-only Blackwell summaries and the empty sample at `2025-03-01T00:00:00Z`. Missing historical delivery versions and authorized social material remain [open evidence gaps](todo.md). A passing mock does not supply those inputs.
