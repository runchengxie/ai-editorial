# Collection review, 27–28 December 2026

[简体中文](source-policy.zh-CN.md) · [Offline filings](disclosures.md)

Keep automation paused. New filing, discussion and video review commands use local authorized files. A public URL, feed or permissive robots rule alone does not establish reuse rights. This spot check covers selected paths only. No automatic collection or publication was run.

| Source | Evidence and operating decision |
| --- | --- |
| [SEC EDGAR](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data) | The [SEC FAQ](https://www.sec.gov/about/webmaster-frequently-asked-questions) lists the structured disclosure RSS feed, illustrates organization and contact details in User-Agent and gives a 10 requests/second ceiling. The fork declares a crawler and a site link. It lacks a verified contact and shared client budget. Neither reviewed SEC host returned a usable robots response. As a local precaution, pause guarded requests to sec.gov and its subdomains, including the feed. Local filing search is unchanged. |
| [arXiv API terms](https://info.arxiv.org/help/api/tou.html) | Legacy interfaces including RSS and the query API share a limit of one request every three seconds and a single connection across machines under the operator's control. Descriptive metadata is available under CC0. Check each work's license before redistributing content. The targeted feed uses the query API. |
| [Shanghai](https://www.sse.com.cn/home/legal/), [Shenzhen](https://www.szse.cn/application/laws/index.html), [Beijing](https://www.bse.cn/application/Licensing_unit.html) | Respect usage restrictions and check specific data licenses before retrieval or redistribution. The three www robots probes returned 404, empty 200 and 403 respectively. No automated access assumed. |
| [Bilibili](https://open.bilibili.com/agreement/developer-service), [Douyin](https://www.douyin.com/draft/douyin_agreement/douyin_agreement_user.html?id=6773906068725565448), [Zhihu](https://developer.zhihu.com/content/order-agreement) | The checked www video paths were not blocked by the generic robots group. The Zhihu question path was restricted. Developer terms are scoped to the granted service. No automated login, extraction or replay. Use authorized local transcripts and notes. |
| [OpenAI News RSS](https://openai.com/news/rss.xml) | The [robots file](https://openai.com/robots.txt) did not disallow the checked feed. No blanket archive or republication license was verified. Test saved RSS headers and titles locally. |
| [Research Desk RSS](https://runchengxie.com/research-desk-pages/feed.xml) | The generic rule in the [site's robots file](https://runchengxie.com/robots.txt) allowed this path. Manually saved one copy of the project's existing public feed for local tests. No item link was followed. This check covers the feed only. |
| US issuer newsrooms | [Five-host policy review](https://github.com/runchengxie/quant-fundamental-research/blob/1933cc0a0a70a167a850b42b98b02294a2d736f2/docs/event-study.md) found several restrictions on automated access or reuse. Only previously saved releases were checked. Verify each site's conditions and archival rights before any new access. |
| GitHub releases | [REST guidance](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api) recommends serial requests. Respect [quota and secondary limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) and [API terms, section H](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service). The quota tests use a local mock. |
| BestBlogs | The [project](https://github.com/ginobefun/BestBlogs) lists RSS subscriptions. [Terms effective 24 March 2026, sections 5–6](https://www.bestblogs.dev/en/terms) restrict automated access to the public API with a valid key and limit redistribution. We could not confirm a separate permission for the five WeChat bridge feeds. Keep automatic reads paused and confirm their scope with the provider first. |
| Turing feeds | [Seven feeds hosted on GitHub](https://github.com/alan-turing-institute/ai-rss-feeds) depend on a third-party generator. Check rights for the feed and each original source separately. |

## Inspect the catalog offline

The [catalog](../configs/industry/sources.json) lists 86 sources across 55 hosts. It marks 81 active on 52 hosts, including 61 RSS feeds, 18 JSON lists and two HTML pages. All use HTTPS. The shortest interval is 240 minutes and both full-text publication flags are off. Four RSS configurations can add up to 24 [date checks](../packages/editorial-magazine/backend/evidence.ts) per magazine run. Separate body reads, retries and redirects can add more requests. An active catalog entry cannot establish runtime state or permission.

Run the following from the repository root with Node 24 and the workspace packages installed. It reads the local catalog, applies the magazine's filter and prints aggregate counts without fetching a feed.

```sh
node --input-type=module <<'JS'
import { readFileSync } from "node:fs";
import { sourceAccess } from "./packages/editorial-magazine/backend/selection.ts";
const { sources } = JSON.parse(readFileSync("configs/industry/sources.json", "utf8"));
const active = sources.filter(s => s.enabled !== false);
const allowed = active.filter(s => sourceAccess(s) === "allowed");
const paused = active.filter(s => sourceAccess(s) === "paused");
const groups = Object.groupBy(active, s => new URL(s.config.feedUrl ?? s.config.url).hostname);
const shared = Object.entries(groups).filter(([, rows]) => rows.length > 1);
const details = allowed.filter(s => s.config.detail?.publishedAtAuthoritative);
const limit = details.reduce((a, s) => a + Math.min(8, Math.max(1, Math.trunc(Number(s.config.detail.maxFetches) || 8))), 0);
console.log({ total: sources.length, active: active.length, hosts: Object.keys(groups).length,
  allowed: allowed.length, paused: paused.length,
  allowedHosts: new Set(allowed.map(s => new URL(s.config.feedUrl ?? s.config.url).hostname)).size,
  fullText: sources.filter(s => s.site_fulltext || s.syndicate_fulltext).length,
  dateChecks: details.length, dateCheckLimit: limit });
for (const [host, rows] of shared) console.log(host, rows.length);
JS
```

The [magazine filter](../packages/editorial-magazine/backend/selection.ts) admits 75 entries on 50 hosts. On 28 December five feeds on `wechat2rss.bestblogs.dev` still lacked separate permission and verifiable robots rules. Those five and one SEC feed stay in the health denominator of 81. The collection report marks them `paused` before a read. Its `allowedSources` counts eligible starting URLs. Redirects to a paused host also stop.

The [host check](../packages/backend/src/lib/source-access.ts) runs before DNS on each guarded HTTP hop, including a forced refresh. A private network exception cannot lift it. A held target cannot start a Jina read or create its receipt. A direct article read that encounters the hold on a redirect stops before renderer fallback. Local tests use a mock dispatcher and a test database. Other services can follow redirects outside this process, so this control cannot verify their final destinations.

Technical eligibility does not establish permission. Before enabling any source, recheck terms, actual host and redirect paths, contact identification, permitted fields, retention, deletion and downstream rights. Stop on access refusal, challenge, unclear permission or withdrawal. Do not change accounts or routes to bypass a refusal.

## What the request controls cover

Local tests on 28 December 2026 checked the request controls below. They used no live sources. Guarded HTTP bounds response size and time and checks each redirect destination. Protected requests stay on the original origin.

Free listings, linked scripts, HTML metadata, direct article reads and their alternate Markdown copies [share pauses within one process](../packages/backend/src/lib/source-rate.ts). Before sending each hop, check the actual origin again after waiting. A 429 or error with Retry-After pauses both the initial and responding origins as soon as the headers arrive, even if the body is too large. A redirect with [Retry-After](https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.3) ends this attempt before contacting the next destination. An unusable delay defaults to 60 seconds. Only listing GETs can retry an eligible transient error once. Script, detail and article reads get no extra retry or private-feed exception.

RSS, HTML and JSON lists can reuse an ETag or Last-Modified value when the configuration still matches. A 304 is valid only for the recorded destination. The GitHub queue applies the quota headers even on a 304. The in-memory test in `tests/github-listing.standalone.test.ts` covers a waiting second feed and release at the reset time.

The 18 active release feeds share `https://api.github.com`. Both direct and redirected requests to that API run one at a time within this queue. Queue time counts against the caller's deadline. A 403 or 429 ends the request. A response with `x-ratelimit-remaining: 0` holds later requests even when the current result is usable. With both Retry-After and a valid exhausted-quota reset, the later time wins. Repeated GitHub refusals without a usable wait increase the fallback from 1 to 2, 4, 8 and then 16 minutes. A successful response clears the refusal count. The fallback is a local precaution. It does not authorize retrying a denied request.

Only a completed HTTP 200 HTML or Markdown page can lead to paid article rendering when direct extraction fails. A transport error may hide an authentication challenge. Refusals, timeouts, oversized reads, other status codes and detected access walls stop the direct read. This also applies to a refusal or transport failure at a linked Markdown copy. The detail reader may keep already read metadata. It leaves the body empty. A missing alternate (404) still permits use of the original page.

[Cloudflare's documented challenge header](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/challenge-pages/detect-response/) stops a source request before consuming its body or following a redirect. An HTTP 200 alone is insufficient. The reader also checks for known login, geography, firewall and human verification pages. It inspects the title, first HTML heading and opening Markdown line for status labels such as `429 Too Many Requests` and stops on recognized error pages. These checks can miss unfamiliar pages. A configured renderer checks the requested origin's cooldown before opening a receipt. No renderer contact or paid receipt was observed on the simulated refusals.

All guarded reads to arxiv.org and its subdomains in this process share a serial queue, including redirects and retries. Wait at least three seconds after the last response finishes before starting another request. The wait counts against the original timeout. A 429 on one host pauses its siblings. A renderer cannot share this queue, so direct arXiv targets cannot be sent to it. This conservative local limit is broader than the legacy API rule. Before enabling any collection, account for other clients and machines. The in-memory checks in `tests/source-budgets.standalone.test.ts` require no publisher access.

### Sharing a local request budget

Workers on one host must use the same private `AIHOT_DATA_DIR` on a local filesystem. Guarded requests to the GitHub API and arXiv, including images, redirects and retries, take separate [per-provider locks](../packages/backend/src/lib/source-slot.ts). The lock covers the response body. Waiting uses the original deadline. The next process observes the saved interval and cooldown, including after a normal restart. An external renderer cannot participate, so direct targets on either service are excluded from rendering.

Only timestamps and a refusal count persist under `source-budgets/`. An interrupted write or killed worker may leave a lock. Keep requests paused. Before moving a leftover lock aside, stop all participating readers, check outstanding requests, preserve the state and any pending file, and honor the latest applicable wait. Unknown outcomes need review. Age alone cannot release a lock. Unreadable state stops the request.

The independent processes in `tests/shared-source-budget.standalone.test.ts` use in-memory replies. Other origins retain process-local pauses. Separate machines, different data directories, traffic inside a renderer and video helpers remain outside these controls. Automatic robots checks remain open. A [robots rule](https://www.rfc-editor.org/rfc/rfc9309.html#section-1) cannot grant access. After the web build, run `npm run test:standalone` for listing and redirect fixtures. Run `npm test` with a dedicated test database to exercise `tests/error-page-extraction.test.ts` and the local renderer stub.

The scheduling switch does not block a manual preview. Preview can contact a source or incur charges. Existing WeChat source IDs and receipts remain readable. The Dajiala collector is retired and any separate ingest requires authorized material and a configured token. No token or model key is needed for offline review.

An explicit DashScope `403 AccessDenied.Unpurchased` ends that request by default. With separate authorization, `DASHSCOPE_ACCESS_RETRIES_ENABLED=true` permits two further attempts for that exact response, subject to the caller’s deadline and a fresh budget check. It does not enable model calls. An unknown paid outcome always waits for operator investigation and manual release.

## Evidence for the manual pairing check

The [nine additional documents](disclosures.md) reviewed on 28 December 2026 use bibliographic fields from US patent publications, vacancy numbers from the US Bankruptcy Court for the Eastern District of Louisiana and mission references from NASA. Record only factual identifiers, dates, locators and stage descriptions in your own words. The [US Copyright Office](https://www.copyright.gov/help/faq/faq-protect.html) distinguishes facts from their expression. Check [USPTO terms](https://www.uspto.gov/terms-use-uspto-websites), [NASA guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/) and the rights at the actual host separately. Keep original text, graphics, seals and personal details out of the review files.

The [NASA website's robots file](https://www.nasa.gov/robots.txt) allowed the reviewed public paths for the general group. We could not verify robots rules for the technical reports server, patent PDF host or court website. The manual check does not authorize automated requests or redistribution. No source was added to the collection catalog.

The [manual checks](disclosures.md) include eight further procurement notices reviewed on 28 December 2026. The [Cabinet Office guide to published notices](https://www.gov.uk/government/publications/procurement-act-2023-short-guides/buyers-and-suppliers-how-to-use-the-central-digital-platform-the-enhanced-find-a-tender-service-html) describes reuse under the Open Government Licence. [Find a Tender terms, section 6](https://supplierregistration.cabinetoffice.gov.uk/terms-of-use) and [GOV.UK terms](https://www.gov.uk/help/terms-conditions) describe reuse and exceptions. Keep attribution under the [Open Government Licence](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Use the notice fields and publication facts only. Exclude personal details, marks, third-party quotations and attachments with separate rights. [GOV.UK robots](https://www.gov.uk/robots.txt) restricts some paths and agents. The Find a Tender robots check was inconclusive. No automated access was enabled. For a separate, authorized integration, review [official open contracting data](https://www.gov.uk/government/publications/open-contracting) and the exact endpoint policy first.
