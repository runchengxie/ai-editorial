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
dir="$DATA_ROOT/ai-editorial/evaluations/e1-example"
node "$script" --catalog "$dir/catalog.json" --market SSE --code 600001 --from 2026-02-01 --to 2026-02-02
node "$script" --catalog "$dir/catalog.json" --store "$dir/events.sqlite" --issuer ACME --social "$dir/posts.json" --as-of 2026-02-03T00:00:00Z
node "$script" --store "$dir/events.sqlite" --review "$dir/review.json"
```

- Use SSE, SZSE, BSE or SEC. Give each filing a unique ID (SEC accession with hyphens), attachment IDs and an optional retained body SHA-256. A missing body is explicit. Use a new ID and amends for supplements. Filter by --issuer, --name or --parent. Entity dates include both ends. Split names, tickers and parent changes into separate validity intervals. Ambiguous matches stay unresolved. Keep earlier catalogs for replay. Supply the actual observation of each mapping and filing. Unknown publication time excludes a filing at a cutoff.
- Group by issuer, region, project and lot. Stages include tender, candidate, award, contract, acceptance, termination, patent_application, patent_grant, hiring and supply. Missing lots remain unknown. For financing use `{"type":"funding","deal":"D1","currency":"USD","amount":"100","round":"A"}`. Use null for unknown terms. Review conflicting terms against the linked E1 fields. Group IDs are curated. The synthetic check expects six stages together, a second lot separate, one unknown and two reports in one deal. No real-world error rate follows.
- Supply [S1](https://github.com/runchengxie/social-media-research) output or `{"schema":"social-snapshots.v1","records":[],"outages":[]}`. Match exact E1 source URLs. Use origin for every known copy. Count distinct roots of E1 citations even without a social original. Cycles have no known root. Deleted posts no longer count as mentions. Verify actual independence manually. Ten reposts add ten mentions and no roots. Versioned E1 evidence alone changes dispute status. Questions flag missing dates, bodies, summaries and disputes.
- Review locally with `{"schema":"event-review.v1","approved":true,"as_of":"2026-02-03T00:00:00.000Z","items":[{"id":"demo-01","sha256":"REPLACE","source":"https://example.org/notice","en":"Trial","zh-CN":"试用"}]}`. Substitute the real UTC approval time, latest claim digest and an exact original evidence HTTPS URL without query or fragment. The E1 demo uses a label and needs a new version with the URL. Review the public wording and rights before approval. The file is an operator attestation, not authentication. Reviews expire after 24 hours. Only bilingual copy, source, availability and dispute flag reach the Pages projection. This command never publishes.

For offline matching evaluation only, add `--pairs labels.json` to the first command with human judgments such as `[{"left":"notice-1","right":"notice-2","same":false}]`. The audit counts false merges, missed merges and unresolved pairs separately. Never use evaluation labels as historical features.
