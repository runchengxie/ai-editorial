# Review local filings and discussion

[简体中文](disclosures.zh-CN.md) · [Company events](company-events.md) · [Collection review](source-policy.md)

Prepare an authorized UTF-8 catalog outside Git. Use the following synthetic example. The index is a local JSON file. Commands validate and filter it in memory, with a 2 MiB limit per input. No source is contacted.

```json
{"schema":"disclosures.v1","entities":[
 {"issuer":"ACME","market":"SSE","code":"600001","aliases":["Acme"],"parent":null,"from":"2020-01-01","to":null,"seen":"2026-02-01T00:00:00Z"}
],"filings":[
 {"id":"notice-1","issuer":"ACME","market":"SSE","code":"600001","day":"2026-02-01","form":"notice","title":"Trial","url":"https://example.org/notice","published":"2026-02-01T12:00:00+08:00","seen":"2026-02-02T09:00:00Z","amends":null,"body_sha256":null,"attachments":[],"claims":["demo-01"],"subject":{"type":"project","project":"equipment","region":"east","lot":"1","stage":"tender"}}
]}
```

```sh
script=packages/editorial-workbench/scripts/disclosures.ts
dir="$DATA_ROOT/research-desk/evaluations/e1-example"
node "$script" --catalog "$dir/catalog.json" --market SSE --code 600001 --from 2026-02-01 --to 2026-02-02
node "$script" --catalog "$dir/catalog.json" --store "$dir/events.sqlite" --issuer ACME --social "$dir/posts.json" --as-of 2026-02-03T00:00:00Z
node "$script" --store "$dir/events.sqlite" --review "$dir/review.json"
```

- Use SSE, SZSE, BSE or SEC. Keep the original filing ID (SEC accession with hyphens), attachment IDs and optional body SHA-256. Use a new ID and amends for supplements. Filter by --issuer, --name or --parent. Entity dates include both ends. Split names, tickers and parent changes into separate validity intervals. Ambiguous matches stay unresolved. Keep earlier catalogs for replay. Supply the actual observation of each mapping and filing. Unknown publication time excludes a filing at a cutoff.
- For a mainland filing with multiple securities, repeat its row once per code. Only `code`, its `seen` and optional `index_sha256` may differ. Keep leading zeros. The [filing archive](https://github.com/runchengxie/quant-fundamental-research/blob/main/docs/filings.md) owns the index receipt. Its digest identifies a saved page. Only `body_sha256` identifies a retained original. Conflicting records, changed receipts for the same code and multiple codes on one SEC accession fail validation.
- The index returns one filing with all visible links in `securities`. Code, name and parent must match one link. The top-level code and identity refer to the earliest matching observation, with ties ordered by code. If any visible identity is unresolved the filing stays out of project and financing groups. A second code never adds a second report.
- Group by issuer, activity, region, project and lot. Stages include tender, candidate, award, no_award, contract, acceptance, completion, termination, patent_application, patent_grant, hiring and supply. Use `no_award` for an explicit decision to leave a lot unawarded. Use `completion` for a finished contract. Record acceptance or early termination only with direct support. Missing lots remain unknown. For financing use `{"type":"funding","deal":"D1","currency":"USD","amount":"100","round":"A"}`. Use null for unknown terms. Review conflicting terms against the linked E1 fields. Group IDs are curated. The synthetic check expects six stages together, a second lot separate, one unknown and two reports in one deal. No real-world error rate follows.
- Supply [S1](https://github.com/runchengxie/social-media-research) output or `{"schema":"social-snapshots.v1","records":[],"outages":[]}`. Match exact E1 source URLs. Use origin for every known copy. Count distinct roots of E1 citations even without a social original. Cycles have no known root. Deleted posts no longer count as mentions. Verify actual independence manually. Ten reposts add ten mentions and no roots. Versioned E1 evidence alone changes dispute status. Questions flag missing dates, bodies, summaries and disputes.
- Review locally with `{"schema":"event-review.v1","approved":true,"as_of":"2026-02-03T00:00:00.000Z","items":[{"id":"demo-01","sha256":"REPLACE","source":"https://example.org/notice","en":"Trial","zh-CN":"试用"}]}`. Substitute the real UTC approval time, latest claim digest and an exact original evidence HTTPS URL without query or fragment. The E1 demo uses a label and needs a new version with the URL. Review the public wording and rights before approval. The file is an operator attestation, not authentication. Reviews expire after 24 hours. Only bilingual copy, source, availability and dispute flag reach the Pages projection. This command never publishes.

For offline matching evaluation only, add `--pairs labels.json` to the first command with human judgments such as `[{"left":"notice-1","right":"notice-2","same":false}]`. The audit counts false merges, missed merges and unresolved pairs separately. Never use evaluation labels as historical features.

### Replay social versions across platforms

Use the full `social-snapshots.v1` export from [Social media research](https://github.com/runchengxie/social-media-research/tree/f4600b3fa3a2b998ec9603545ff63c63508497ac). The producer owns local files and platform versions. Research Desk resolves their attribution at the cutoff. A version is identified by platform, exact source URL and version number. Duplicate observations at the same instant can use different offsets. Conflicting copies of one version or reversed observation times within a stream stop the review.

Each active URL adds at most one mention even if a feed and a note both report it. The platform list retains both channels. A deletion removes that platform's mention and preserves the last known attribution if the deletion omitted it. Missing dates do not establish historical visibility. A cycle or competing origins for a cited URL produce `check_social_attribution`. Unresolved paths contribute neither mentions nor independent sources. Only E1 evidence can change dispute status.

Set `SOCIAL_MEDIA_RESEARCH_CHECKOUT` to a trusted absolute checkout with Python 3.11+ (`PYTHON` overrides `python3`). Run `node --test packages/editorial-workbench/tests/social-handoff.ts` in Research Desk. It creates temporary fictional notes, RSS, SRT and VTT files and invokes the offline exporter. Across four cutoffs, mentions progress from 0 to 1 to 2 and back to 1, with one independent source throughout. The test needs no login and provides no evidence of live platform access.

### Check an RSS snapshot against the cutoff

Use the original item link as the comparison URL. On 27 December 2026, the four entries in one manually saved [reader feed](https://runchengxie.com/research-desk-pages/feed.xml) still linked to the earlier site address. S1 preserved their links, titles, dates and first observation. Repeating the snapshot added zero versions. E4 found no mentions one millisecond before observation and one per exact link at observation. Substituting the new site address matched none. Verify any redirects and attribution separately before declaring a shared source.

A change of offset alone does not create a version when the instant, platform, source, content and attribution agree. Use timestamps with a zone and at most three fractional digits. Undated or zone-less items stay out of history. An issue date cannot establish the publication time of a linked announcement.

## Check report pairs without preassigning deals

Use this offline check for authorized notices and news outside the exchange index. Save this synthetic example as reports.json and `[{"left":"a","right":"b","same":true}]` as pairs.json outside Git. The first command proposes one match. The second scores it. Neither persists a link.

```json
{"schema":"diligence-reports.v1","observed":"2026-02-15T12:00:00Z","reports":[
 {"id":"a","issuer":"Buyer","source":"https://example.org/award","location":"p1","day":"2026-02-01","subject":{"type":"project","project":"RFQ 10","region":"NW","lot":"01","stage":"award"}},
 {"id":"b","issuer":"Buyer","source":"https://example.org/contract","location":"p2","day":"2026-02-11","subject":{"type":"project","project":"RFQ 10","region":"NW","lot":"01","stage":"contract"}}
]}
```

```sh
node packages/editorial-workbench/scripts/disclosures.ts --reports reports.json
node packages/editorial-workbench/scripts/disclosures.ts --reports reports.json --pairs pairs.json
```

Give each mention a stable ID, a resolved issuer (the buyer for procurement), a canonical HTTPS document URL, a separate locator and the publication day in the review time zone or null. Record the review time in observed. This diagnostic accepts 2–100 mentions. It does not support historical selection. Preserve actual timestamps and versions in E1.

- Compare each pair once across distinct document URLs for one issuer and subject type. Record each stage separately. In `--reports` only, enter `null` for an unstated procurement `project` reference or `region`. Retain both keys. Missing fields appear in `missing`. The filing catalog still requires both values.
- For `project` reports without an OCID on either side, compare the reference, region and lot after normalizing case, whitespace and Unicode. Keep leading zeros. If any of the three is unknown, leave the pair for review. Never infer a lot from a contract number.
- In procurement reports, add `"ocid":"ocds-a12b34-Example-A"` inside `subject` only when the notice states an [Open Contracting ID](https://standard.open-contracting.org/latest/en/schema/identifiers/). The example is synthetic. This tool checks the format and a 240-character limit. It cannot verify the issuer or the identifier against a registry. Keep the contract number and page in `location`.
- If either side supplies an OCID, `scope: "procurement_lot"` means the pair is being checked for the same [lot within that process](https://extensions.open-contracting.org/en/extensions/lots/master/). Both OCIDs and both lot IDs must be present. Compare them exactly, including case, after trimming the lot fields. A missing identifier leaves `match` null. When the four identifiers are present, a missing region or reference does not prevent a decision. Check changes in region and reference under `differences` even when `match` is true. Never combine contracts or add their amounts based on a lot match.
- For funding, replace subject with `{"type":"funding","currency":"USD","amount":"12000000","qualifier":"exact","round":null}`. Use base currency units and null for unknown fields. Qualifier is exact, over, under, approximate or null if the amount is absent. Reports at most 31 calendar days apart require equal exact positive amounts in the same currency with no conflicting round. For longer gaps, separate the pair only for different known rounds or unequal exact amounts in one currency. Leave other pairs unresolved. This is a check on reported terms. It cannot identify extensions or distinguish every similarly sized deal.
- Use null for an undecidable reference judgment. Omitted and null judgments count as unlabelled. unknown_pairs counts abstentions on labelled pairs. checked counts decisions with a label. Self-pairs and duplicate or reversed labels fail both audit modes. Here an out-of-scope label also fails. Inspect differences, missing and match for each pair before acting. No transitive merging.

### Match a patent, a vacancy or a supply reference

Use one of these synthetic `subject` objects in each `--reports` entry. Keep the same type on both sides and confirm the issuer first. Do not put these objects in the filing catalog.

| Example | What a match means | Stages |
| --- | --- | --- |
| `{"type":"patent","stage":"patent_application","office":"US","application":"12/345,678"}` | Same application at the same patent office for the same issuer | `patent_application`, `patent_grant` |
| `{"type":"hiring","stage":"announcement","notice":"VAC-01"}` | Same vacancy notice at one employer | `announcement`, `amendment`, `withdrawal` |
| `{"type":"supply","stage":"dispatched","supplier":"Seller","program":"Cargo","reference":"01"}` | Same reference for one supplier and program at one buyer | `planned`, `dispatched`, `arrived`, `accepted` |

Keep every key. Enter `null` for an unknown identifier. Avoid placeholders such as `N/A` or `unknown` and invisible control characters. Missing identifiers defer the decision even if other fields differ. Use exact text, including case and leading zeros, after trimming outer whitespace. Enter the two-letter office code in uppercase. For a [US application number](https://www.uspto.gov/patents/apply/filing-online/info-application-number), enter the two-digit series, a slash and six digits. Only the thousands comma is optional. Other offices use literal comparison. Check the [publication number](https://www.uspto.gov/patents/apply/applying-online/publication-number) and [document kind](https://www.uspto.gov/patents/search/authority-files/uspto-kind-codes) separately.

The result gives `scope` as `patent_application`, `hiring_notice` or `supply_reference`. The two `stages` follow the left and right record IDs, which may differ from chronological order. A common number alone cannot prove a grant, a hire or delivery. Confirm each claim against its own evidence. Reused numbers require manual review.

For older `project` entries the filing index and report check separate procurement, patents, hiring and supply even with identical keys. A pair across activities reports `match: false` and `activity` in `differences`. It may still be related commercially. Keep each representation consistent within a review. Different subject types are never compared.

### Nine public documents checked on 28 December 2026

One reviewer could see the identifiers. The three matches and six splits agreed with the recorded judgments. Removing those judgments left the predictions unchanged. This small selected sample cannot establish general accuracy or historical availability.

- The [application publication](https://patentimages.storage.googleapis.com/f6/e3/b3/7205408054ece4/US20120111599A1.pdf#page=1) and [grant](https://ntrs.nasa.gov/api/citations/20180003644/downloads/20180003644.pdf#page=1) have the same application number in field (21) despite a change of title. The grant's field (65) identifies the earlier publication. A [second grant](https://ntrs.nasa.gov/api/citations/20190000782/downloads/20190000782.pdf#page=1) for the same NASA entity cites another publication.
- The US Bankruptcy Court for the Eastern District of Louisiana issued a [vacancy](https://www.laeb.uscourts.gov/sites/laeb/files/24-03CaseAdministratorVacancyAnnouncement.pdf#page=1) and [amendment](https://www.laeb.uscourts.gov/sites/laeb/files/24-03AmendedCaseAdministratorVacancyAnnouncement.pdf#page=1) under 24-03. The amendment drops the date for preferential consideration. The amendment repeats the original date, so its publication day remains unknown. The [earlier opening](https://www.laeb.uscourts.gov/sites/laeb/files/23-1CaseAdministratorVacancy.pdf#page=1) had the same title and a different notice number.
- NASA's reports of a [launch](https://www.nasa.gov/blogs/commercialresupply/2024/03/21/nasas-spacex-crs-30-liftoff-at-455-p-m-edt/) and [docking](https://www.nasa.gov/blogs/commercialresupply/2024/03/23/dragon-spacecraft-docks-to-station-with-new-science-supplies-2/) cover SpaceX's 30th commercial resupply mission. The docking report confirms the earlier launch time and site. The [29th mission](https://www.nasa.gov/news-release/nasa-spacex-launch-new-science-hardware-to-space-station/) was separate. Neither docking nor launch establishes contractual acceptance.

[Source review and limits](source-policy.md)

### Manual check on 27 December 2026

The two Bradford notices describe a [two-lot award](https://www.find-tender.service.gov.uk/Notice/069506-2025) and [signed contracts](https://www.find-tender.service.gov.uk/Notice/072788-2025). The scope names two lots. The aggregate supplier entry does not establish a unique lot. The financing comparison used an [earlier Wayve round](https://assets.publishing.service.gov.uk/media/62ff438c8fa8f504cdec92df/cam-2025-realising-benefits-self-driving-vehicles.pdf#page=69), the [7 May 2024 announcement](https://www.gov.uk/government/news/vote-of-confidence-in-uk-economy-as-british-ai-company-wayve-secures-over-1-billion-to-develop-ai-for-self-driving-vehicles) and the [10 May](https://www.gov.uk/government/news/leading-tech-firms-invest-over-2-billion-in-the-uk-in-one-week) and [21 May](https://www.gov.uk/government/news/british-ai-pioneers-share-1-million-in-prizes-as-government-unveils-inaugural-manchester-prize-finalists) reports. The 10 May amount is a lower bound. Repeated reporting adds no independent confirmation.

| Cross-document pairs | Reference unknown | Abstained on known label | Matched correctly | Separated correctly | False merges / missed merges among decisions |
| --- | ---: | ---: | ---: | ---: | ---: |
| Procurement (6) | 2 | 0 | 2 | 2 | 0 / 0 |
| Funding (6) | 0 | 3 | 1 | 2 | 0 / 0 |

The rule decided 7 of 10 labelled pairs. It found three of five known links. Two links and one non-link still need review. Merging everything within the same issuer and type would have combined five unrelated pairs. One reviewer assigned labels using the [procurement process identifier](https://standard.open-contracting.org/latest/en/schema/identifiers/), lot descriptions and references to earlier announcements. The reviewer saw the sources before setting the rule. This is a small exploratory check. Test unseen projects and independent labels before estimating error rates.

### Same buyer and lot numbers in different projects

After fixing the rule at [8f60558](https://github.com/runchengxie/research-desk/commit/8f60558d5dfe14b0747d01c12eb6c263508fdf5a), we tested two more notices. Cumberland Council used lots 1 and 2 in both the [27 November 2025 charging tender](https://www.find-tender.service.gov.uk/Notice/077709-2025/PDF#page=1) and the [30 December 2025 play equipment contracts](https://www.find-tender.service.gov.uk/Notice/086433-2025/PDF#page=1). The tender is an older version. Its reference is on page 5. The contract notice gives its reference on page 1. The procurement process identifiers and subject matter confirm separate projects.

All four cross-document pairs stayed separate, including both pairs sharing a lot number. Supplying the reference judgments left the decisions unchanged. These four negative cases test false merges only. They add no information about missed links. The same reviewer prepared the labels. Keep these results separate from the first sample.

### One lot with different project references

Kirklees published a [tender on 25 June 2025](https://www.find-tender.service.gov.uk/Notice/035005-2025/PDF#page=1) and [framework contracts on 12 November 2025](https://www.find-tender.service.gov.uk/Notice/073100-2025/PDF#page=1). Each listed loft insulation as lot 1 and cavity wall insulation as lot 2. A [direct award on 9 March 2026](https://www.find-tender.service.gov.uk/Notice/020733-2026/PDF#page=1) listed contract 3 under lot 1. The project reference changed and the later notice listed a broader set of contract locations. All three notices give the same OCID on page 1.

The five mentions form eight cross-document pairs. The original rule found two of the four known links. Adding only the published OCID found all four. The four unrelated pairs stayed separate in both runs. The direct award and the framework contract remain distinct. The reviewer also used the OCID to judge the pairs, so this tests how the tool uses the field. Independent labels on other procurements are still needed to measure accuracy.

### Completion notices and an unawarded lot on 28 December 2026

Only four of seven known links could be recovered using the published process IDs. Three links to completed contracts still lacked a lot number. Do not substitute contract numbers for those missing IDs.

- AHDB published [contract 1](https://www.find-tender.service.gov.uk/Notice/033941-2025) and [contract 2](https://www.find-tender.service.gov.uk/Notice/033942-2025) separately. The [later notice](https://www.find-tender.service.gov.uk/Notice/005403-2026/PDF#page=1) records completion of both. Each contract can be followed by number and scope. The evidence cannot establish whether the two entries cover the same lot.
- Bradford Teaching Hospitals reported [one contract](https://www.find-tender.service.gov.uk/Notice/086411-2025) and its [completion](https://www.find-tender.service.gov.uk/Notice/002767-2026/PDF#page=1). The actual end was earlier than planned. The stated reason supports completion. Acceptance would need separate evidence.
- Derby Homes [invited bids](https://www.find-tender.service.gov.uk/Notice/039291-2025) for laundry and kitchen equipment. Its [award decision](https://www.find-tender.service.gov.uk/Notice/056645-2025) left the kitchen lot unawarded. The [contract](https://www.find-tender.service.gov.uk/Notice/067347-2025) covers laundry equipment. The stated region changed from UKF to UKF1 for laundry. The unawarded entry gives no region of its own.

| Inputs to the updated reader | Correct matches | Correct splits | False merges | Missed links among decisions | Deferred with a label | No reference judgment |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| No OCID | 1 | 2 | 0 | 2 | 6 | 3 |
| Published OCID | 4 | 4 | 0 | 0 | 3 | 3 |

We fixed the comparison method before reviewing these three new procurements. One reviewer recorded the 14 cross-document judgments from eight notices (11 mentions) before scoring, using links, numbered contracts and the goods or services described. The IDs were visible. The [previous reader](https://github.com/runchengxie/research-desk/commit/56a59b25133963ed58b6536c3e7f3821c3f1abf8) rejected missing references and the new stages. Both rows use the updated reader and vary only the OCID. Withholding the labels left predictions unchanged. These examples cannot estimate general accuracy or establish historical availability.

Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).
