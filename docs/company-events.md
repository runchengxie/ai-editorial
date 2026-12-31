# Replay company claims locally

[简体中文](company-events.zh-CN.md) · [Local search](research-search.md) · [Roadmap](todo.md)

Use Node 24.22.2+ after [setup](editorial-setup.md). This private CLI needs only the installed packages. It never fetches sources, calls a model or publishes. Use a dedicated SQLite file outside Git. Keep excerpts, queries and output private.

Save this synthetic batch as `batch.json` in the new directory `$DATA_ROOT/research-desk/evaluations/e1-example`.

```json
{
  "schema": "company-events.v1",
  "claims": [{
    "id": "demo-01", "version": 1, "effective": "2026-02-02T10:00:00Z",
    "issuer": "ACME", "product": "X", "kind": "sample_shipping",
    "unit": null, "assertion": "X samples shipped", "event": null,
    "note": "Customer acceptance unknown",
    "evidence": [{
      "fields": ["issuer", "product", "kind", "assertion"],
      "stance": "support", "medium": "original", "source": "release-01",
      "location": "p. 2, paragraph 3", "excerpt": "ACME shipped X samples.",
      "quote": "ACME shipped X samples.",
      "published": "2026-02-01T12:00:00+08:00",
      "publication_precision": "timestamp", "first_seen": "2026-02-02T09:00:00Z"
    }]
  }]
}
```

Run from the repository root. The first two commands insert one row then report one duplicate. The cutoff precedes the version by one second and returns zero. The remaining queries each return one row.

```sh
dir="$DATA_ROOT/research-desk/evaluations/e1-example"
script=packages/editorial-workbench/scripts/company-events.ts
node "$script" --store "$dir/events.sqlite" --import "$dir/batch.json"
node "$script" --store "$dir/events.sqlite" --import "$dir/batch.json"
node "$script" --store "$dir/events.sqlite" --as-of 2026-02-02T09:59:59Z
node "$script" --store "$dir/events.sqlite" --issuer ACME --kind sample_shipping --query samples
node "$script" --store "$dir/events.sqlite" --id demo-01 --history
```

## Review evidence in the workbench

Open `/admin/company-evidence` from the [internal workbench](editorial-setup.md) as an administrator on localhost or trusted HTTPS. Choose **View the example** to inspect a fictional shipment. At `2026-02-03` the supplier reports a production-system shipment. At `2026-02-04T14:00:00Z` a customer record changes the classification to samples. Select **Event type** to see the conflicting descriptions. Select the earlier version to inspect its own evidence.

Export a dedicated ledger approved for local review. The file contains every version, including excerpts and private notes. Keep it outside Git and out of publication and study directories.

```sh
(umask 077 && set -C && node "$script" --store "$dir/events.sqlite" --export-review > "$dir/review.json")
```

Open the private JSON file. The browser checks the format, version sequence and digest before display. A `company-events.review.v1` file can contain up to 2,000 versions and 8 MiB. Larger ledgers remain queryable with the CLI. The page sends no records, filenames or searches to a server and saves no evidence in browser storage. Clear the review or close the page when finished. The file remains on disk.

Leave the cutoff blank to include incomplete times. A date means midnight UTC. A timestamp needs `Z` or an offset. The cutoff is inclusive. Search and filters use the last visible version of each claim. Older versions, previous values and counts also respect the cutoff. A missing time excludes that version. A day-end proxy is labelled separately.

Compare the history fingerprint (`history_sha256`) with `manifest.sha256` from the research export of the same ledger state. A match checks that the versions agree. It cannot establish source authenticity, receipt time or study eligibility. Append corrections through the CLI and reopen a fresh export.

## Export a complete research history

Only use a dedicated store whose **entire** history is approved for the study. `--history` is a private query. A keyword or issuer filter can drop the last correction even if the remaining versions have no gaps. Export to a fresh private file, then apply the research cutoff in [event-study](https://github.com/runchengxie/quant-fundamental-research/blob/main/docs/event-study.md).

```sh
(umask 077 && set -C && node "$script" --store "$dir/events.sqlite" --export-history > "$dir/history.json")
```

The example exports one version of `demo-01`. The command accepts only `--store` and `--export-history`. It reads one SQLite snapshot, including records with missing times. The `company-events.history.v1` envelope has `scope=all_versions`, `as_of=null` and these fields.

- `results` lists all versions by ASCII ID then numeric version. Each row includes the issuer ID, version digest, effective and available times, disputed fields and the timing, precision and optional file digest of each citation. Source text, URLs, notes and claim wording stay in the ledger. IDs and digests can still identify private material.
- `manifest.row_count` counts versions. `manifest.heads` lists `[id, last_version]` in the same ID order. `manifest.sha256` hashes compact UTF-8 JSON of the results array with recursively sorted object keys and unchanged array order. Each row's `sha256` separately identifies the full private version.

Retain the manifest independently when freezing a study. A checksum detects accidental changes. It cannot establish who exported the data, what never reached this store or whether use is permitted. The workbench includes records at its cutoff. The study requires a strictly later open before its own cutoff.

## Review and corrections

- Import one UTF-8 JSON file (≤2 MiB, 1–1,000 snapshots). Assign each claim a persistent ID. Use separate IDs for production statements, sample shipments and production-system deliveries. IDs, issuers and kinds start with an ASCII letter or digit and allow letters, digits and `._:-` up to 128 characters. Matching by name or counting independent sources is outside E1.
- To correct a claim, copy the full row, keep its ID, increment `version` by one and record the reason in `note`. Set `effective` to the documented availability of this version. Never backdate edited text. Known effective times cannot decrease and known availability must advance. Reordering evidence or field lists and repeating identical evidence are harmless. A changed row at the same ID and version, a gap or invalid evidence rolls back the batch.
- Each populated field listed in the example plus non-null `unit` and `event` needs support. For conflicting evidence append a second object in the new version with `stance: "refute"` and the affected fields. Keep the supporting evidence. Inspect `disputed_fields` alongside both excerpts. Citation counts do not establish truth.
- Supply a stable source label or public URL, precise location, preserved excerpt and a verbatim substring. Use `summary` for a manual account and `original` for direct text. Archive complete source versions separately. Optional `source_sha256` is the supplied lowercase file digest (64 hex characters). The tool computes SHA-256 of the excerpt and normalized version. It checks substring presence only. Review the original document and field interpretation yourself.
- Use inclusive date bounds such as `{"start":"2026-01-01","end":"2026-03-31","precision":"quarter"}` for a known event (day/month/quarter/year/range). Leave unknown bounds null by setting `event: null`. Disclosure time does not date a shipment.
- Use ISO timestamps with UTC or explicit offset and at most millisecond precision. Label publication as `timestamp`, `sec_acceptance`, `date_end_proxy` (an explicitly supplied end-of-day estimate) or `unknown` for null. A proxy is unsuitable for trading timestamps. A version becomes visible at the latest of effective time, all publication times and first observations. Any null among those times excludes the entire version from historical replay. An unknown event date still allows replay of dated statements.
- Queries are read-only. Without a cutoff the latest version is readable even with missing times. With a cutoff, select the latest eligible version per ID before filtering. Add `--history` for all eligible versions. Combine exact ID, issuer and kind filters with normalized substring search across issuer, product, kind, unit, assertion, notes and excerpts. Results use `company-events.result.v1`. The tool scans snapshots in memory for small local reviews.
