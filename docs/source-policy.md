# Collection review, 27 December 2026

[简体中文](source-policy.zh-CN.md) · [Offline filings](disclosures.md)

Keep automation paused. New filing, discussion and video review commands use local authorized files. A public URL, feed or permissive robots rule alone does not establish reuse rights. This spot check covers selected paths only. No content collection or publication was run.

| Source | Evidence and operating decision |
| --- | --- |
| [SEC EDGAR](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data) | Declare organization and contact in User-Agent. The published ceiling is 10 requests/second across clients. Prefer bulk files and a shared lower budget. Neither SEC host returned a usable robots response here. No live adapter enabled. |
| [Shanghai](https://www.sse.com.cn/home/legal/), [Shenzhen](https://www.szse.cn/application/laws/index.html), [Beijing](https://www.bse.cn/application/Licensing_unit.html) | Respect usage restrictions and check specific data licenses before retrieval or redistribution. The three www robots probes returned 404, empty 200 and 403 respectively. No automated access assumed. |
| [Bilibili](https://open.bilibili.com/agreement/developer-service), [Douyin](https://www.douyin.com/draft/douyin_agreement/douyin_agreement_user.html?id=6773906068725565448), [Zhihu](https://developer.zhihu.com/content/order-agreement) | The checked www video paths were not blocked by the generic robots group. The Zhihu question path was restricted. Developer terms are scoped to the granted service. No automated login, extraction or replay. Use authorized local transcripts and notes. |
| [OpenAI News RSS](https://openai.com/news/rss.xml) | The [robots file](https://openai.com/robots.txt) did not disallow the checked feed. No blanket archive or republication license was verified. Test saved RSS headers and titles locally. |

The repository catalog contains 64 RSS, 20 JSON and two HTML configurations, minimum interval 240 minutes, with both full-text flags off. These are configuration observations only. The remaining endpoints have no blanket policy clearance. Before enabling any source, recheck terms, actual host and redirect paths, contact identification, permitted fields, retention, deletion and downstream rights. Stop on access refusal, challenge, unclear permission or withdrawal. Do not change accounts or routes to bypass a refusal.

Guarded HTTP bounds response size and timeout and checks destinations on redirects. Protected requests stay on the original origin. Listing GETs retry eligible transient errors once. A 429 or error with Retry-After stops the retry and pauses subsequent listing calls on the initial and final origins in this process. A missing or unusable delay falls back to 60 seconds. Already running requests, other workers, intermediate redirects, detail pages and existing video helpers are outside that gate. No shared rate limiter, persisted cooldown or universal robots enforcement was verified. Keep them disabled pending review. Reproduce offline with npm run test:standalone (listing-fetch and http-redirects).
