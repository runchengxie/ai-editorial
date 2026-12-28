# Research Desk

[Roadmap and reference projects](docs/todo.md)

[Online manual](https://runchengxie.com/research-desk/) · [Manual publishing](docs/manual-site.md)

Read the [AI news website](https://runchengxie.com/research-desk-pages/) · [RSS](https://runchengxie.com/research-desk-pages/feed.xml). See [daily publication and its current limits](docs/daily-pages.md).

[简体中文](README.zh-CN.md)

Research Desk is an internal investment research workbench for checking claims against source material, comparing authorized social and video exports and preparing research briefs. AI news is the existing publication. Built on [AIHOT](https://github.com/KKKKhazix/AIHOT).

Find source material, import topics, record claims and limitations, prepare editable evidence packets, review the draft and export Markdown for manual publication. Internal notes stay separate from exports. Changes to evidence invalidate review.

Scheduled generation/publication is paused; see [manual collection, generation and publication](docs/magazine.md#manual-evaluation-automation-paused). The existing website remains online.

## Start here

- [Compare local source material](docs/local-materials.md) with timestamps and frame text before adding an excerpt to private notes.
- [Search local exports](docs/research-search.md) by phrase, platform and observation time for financial and industry research.
- [Review company evidence](docs/company-events.md) by field and compare corrections at a historical cutoff in the private workbench.
- [Article daily/weekly magazine](docs/magazine.md): local Codex generation, evidence, quota receipts and publication.
- [Free source catalog](docs/editorial-sources.md): 86 configured sources (81 enabled), core/optional selection and cost controls.
- [Local setup](docs/editorial-setup.md): Node.js, PostgreSQL, disabled external actions and local validation.
- [Data and configuration contract](docs/editorial-data-contract.md): source, private configuration, runtime data and evaluation outputs.
- [Validation record](docs/editorial-release-validation.md): tested revisions, checks and limitations.
- [Pilot workflow](docs/editorial-pilot.md): editor acceptance and source/quality assessment.
- [Design](docs/superpowers/specs/2026-11-16-editorial-workbench-design.md) and [implementation plan](docs/superpowers/plans/2026-11-16-editorial-workbench.md).
- [Project status and audit](docs/project-status.md): source, deployment, runtime adoption and pending work.
- [Repository layout](docs/repository-layout.md): configuration packages, documentation and stable public endpoints.
- [AIHOT integration and upgrade notes](docs/upstream-integration-20261227.md)
- [Inherited engine guide](docs/upstream-guide.md) and [architecture](docs/architecture.md).

After local setup, open `/admin/editorial`. The new workbench supports English and Chinese; inherited engine pages remain primarily Chinese. Draft preparation assembles an evidence packet without model calls; the separate magazine worker provides model-assisted prose generation.

The dynamic application and workbench remain internal; the separate [research-desk-pages](https://github.com/runchengxie/research-desk-pages) repository owns the public reader. The inherited anonymous site, RSS, API and MCP endpoints still exist, so protect the entire service with loopback binding or an authenticated perimeter. Membership, payments, gated subscriptions, live model-provider configuration and public deployment of the dynamic application are not included. Final branding and public legal text remain pending.

## Attribution

AIHOT provides the collection, analysis, event grouping, administration and publication engine. Retain [LICENSE](LICENSE) and [NOTICE](NOTICE). Research Desk is maintained independently in this repository and uses public sources and its own collected data. AIHOT maintains its private source list and operating data. Source content remains attributable to its publishers.
