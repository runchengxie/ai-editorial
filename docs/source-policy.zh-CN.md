# 采集核查，2026 年 12 月 27 至 28 日

[English](source-policy.md) · [离线公告](disclosures.zh-CN.md)

保持自动化暂停。新增公告、讨论和视频复核命令只用本地授权文件。公开网址、订阅源或 robots 放行均不能单独证明使用权。本次只抽查指定路径，未启动自动采集或发布。

| 来源 | 核查结果与处理 |
| --- | --- |
| [SEC EDGAR](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data) | [SEC 官方问答](https://www.sec.gov/about/webmaster-frequently-asked-questions)列出结构化披露 RSS，给出含机构及联系方式的 User-Agent 示例，注明每秒最多 10 次请求。本项目只声明爬虫名和站点链接，尚未核实联系人及各客户端共享的请求预算。两个 SEC 主机均未返回可用的 robots 规则。项目采取保守做法，在受控请求中暂停访问 sec.gov 及其子域，包括该订阅源。本地公告检索不受影响。 |
| [arXiv 接口条款](https://info.arxiv.org/help/api/tou.html) | RSS 和查询接口等旧版接口共用每 3 秒最多 1 次请求、同时最多 1 个连接的额度，合计所有受控机器。描述性元数据按 CC0 提供。转载全文仍需逐篇核实许可。目录中的定向订阅使用查询接口。 |
| [上交所](https://www.sse.com.cn/home/legal/)、[深交所](https://www.szse.cn/application/laws/index.html)、[北交所](https://www.bse.cn/application/Licensing_unit.html) | 获取及转发前须核对用途限制和具体数据许可。三个 www 主机的 robots 分别返回 404、空白 200 和 403。均不据此推定自动访问许可。 |
| [哔哩哔哩](https://open.bilibili.com/agreement/developer-service)、[抖音](https://www.douyin.com/draft/douyin_agreement/douyin_agreement_user.html?id=6773906068725565448)、[知乎](https://developer.zhihu.com/content/order-agreement) | 抽查的 www 视频路径未被通用 robots 组禁止。知乎问答路径受限。开发者协议仅适用于获得授权的服务。不自动登录、提取或播放，只用授权本地字幕和笔记。 |
| [OpenAI News RSS](https://openai.com/news/rss.xml) | [robots 文件](https://openai.com/robots.txt)未禁止被查订阅路径。未确认批量存档或再发布许可。使用本地保存的 RSS 元数据与标题测试。 |
| [Research Desk RSS](https://runchengxie.com/research-desk-pages/feed.xml) | [本站 robots 文件](https://runchengxie.com/robots.txt)的通用规则允许该路径。手工保存了一份项目已公开的订阅文件用于本地测试。未访问条目链接。本次仅核对该订阅文件。 |
| 美国公司新闻站点 | [五个主机的政策核查](https://github.com/runchengxie/quant-fundamental-research/blob/1933cc0a0a70a167a850b42b98b02294a2d736f2/docs/event-study.zh-CN.md)发现多种自动访问或复用限制。业绩发布只核对已有存档。新增访问前需逐站核对条款和归档许可。 |
| GitHub 版本列表 | [GitHub 文档](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api)建议串行请求。遵守[配额及二级限流](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)和[服务条款 H 节](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service)。限额测试只用本地模拟响应。 |
| BestBlogs | [项目页面](https://github.com/ginobefun/BestBlogs)列出 RSS 订阅。[2026 年 3 月 24 日生效的条款第 5、6 节](https://www.bestblogs.dev/en/terms)将自动访问限于持有效密钥的公开 API，并限制再分发。尚未确认 5 个公众号桥接源有单独许可。保持自动读取暂停，先向提供方确认适用范围。 |
| Turing 订阅源 | [托管在 GitHub 的 7 个订阅源](https://github.com/alan-turing-institute/ai-rss-feeds)依赖第三方生成。订阅文件和各原始来源的使用权需分别核对。 |

## 离线核对目录

[目录](../configs/industry/sources.json)共有 86 个信源，涉及 55 个主机。其中 81 个标为启用，分布在 52 个主机，包括 61 个 RSS、18 个 JSON 和 2 个网页列表。地址均使用 HTTPS，最短间隔 240 分钟，两个全文发布开关均关闭。按 4 个 RSS 的配置，杂志任务每轮最多另查 24 个链接来[核对原始日期](../packages/editorial-magazine/backend/evidence.ts)。正文读取、重试和跳转还会增加请求。目录标记不能证明运行状态或访问许可。

安装工作区依赖后，在仓库根目录用 Node 24 运行以下命令。它读取本地目录，应用杂志筛选规则并输出汇总计数，不访问订阅源。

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

共有 50 个主机的 75 条配置通过[杂志筛选](../packages/editorial-magazine/backend/selection.ts)。12 月 28 日复核时，指向 `wechat2rss.bestblogs.dev` 的 5 条订阅仍未确认单独许可，也未能核实桥接主机的 robots 规则。这 5 条和 1 条 SEC 订阅都在请求前标为 `paused`，核算来源健康度时分母仍为 81。报告中的 `allowedSources` 只统计通过筛选的起始网址。跳转至暂停主机时也会停止。

受控 HTTP 请求每次跳转都在 DNS 解析前[核对主机](../packages/backend/src/lib/source-access.ts)。强制刷新或允许访问私有网络都不会取消暂停。直接指定暂停主机时，程序不会发起 Jina 请求或生成付费回执。直接读取正文后跳转到该主机时，也不会改用渲染服务。测试使用本地模拟响应和临时数据库。第三方服务在外部跟随的跳转无法由本进程核查。

通过技术筛选不能证明获得授权。启用前重新核查条款、实际主机及跳转路径、联系标识、允许字段、保留期限、删除和下游使用权。遇到拒绝访问、验证挑战、权限不清或撤回即停止。不得换账号或线路绕过拒绝。

## 请求限制的覆盖范围

以下控制措施于 2026 年 12 月 28 日通过本地测试，未访问真实信源。HTTP 层限制响应大小和超时，跳转时检查目的地，受保护请求不得跨源。

免费列表、解析列表所需的脚本、详情页 HTML 元数据、直接读取的正文和备用 Markdown 在[同一进程内共用等待状态](../packages/backend/src/lib/source-rate.ts)。每次跳转都在排队后、发送前复查实际来源。收到 429 或带 Retry-After 的错误响应头就暂停初始来源和返回该响应的来源，即使响应体过大也会生效。跳转响应带有 [Retry-After](https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.3) 时，在访问下一站前结束此次尝试。等待时间无效时默认 60 秒。只有列表 GET 在符合条件的临时错误后最多重试一次。脚本、详情和正文请求不增加重试，也不沿用私有订阅源的访问例外。

RSS、网页和 JSON 列表在配置未变时可复用 ETag 或 Last-Modified。只有响应地址与记录一致，才接受 304。GitHub 返回 304 时仍会检查配额。`tests/github-listing.standalone.test.ts` 在内存中验证第二个信源排队等待和配额重置后恢复。

18 个启用的版本源共用 `https://api.github.com`。直接访问或跳转至该 API 都要逐个排队，等待时间计入原超时预算。403 或 429 会结束本次请求。响应带有 `x-ratelimit-remaining: 0` 时，本次成功结果仍可用，后续请求暂停。若同时有 Retry-After 和有效的配额重置时间，按更晚的时间恢复。GitHub 连续拒绝且没有有效等待时间时，默认间隔由 1 分钟增至 2、4、8 分钟，最长 16 分钟。成功响应清零拒绝次数。这是本地预防措施，等待结束不代表获准重试被拒绝的请求。

直接提取正文失败时，只有已经完整收到的 HTTP 200 HTML 或 Markdown 页面才可能触发付费渲染。网络错误可能掩盖认证要求。遇到拒绝、超时、正文超限、其他状态码或识别出的受限页面时，停止本次直接读取。备用 Markdown 遇到拒绝或网络异常也会停止。详情页读取器可以保留已读到的元数据，正文留空。备用页不存在（404）时仍可使用原页面。

遇到 [Cloudflare 说明的验证页响应头](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/challenge-pages/detect-response/)时，在读响应体和跟随跳转前停止信源请求，即使状态码是 200。程序也检查已知登录页、地区限制、防火墙拦截和人机验证提示。程序会检查网页标题、第一个一级标题和 Markdown 首行，遇到 `429 Too Many Requests` 等状态提示或已识别的错误页就停止。未见过的页面仍可能漏检。渲染服务在创建回执前会先检查目标来源的等待状态。本地模拟的拒绝用例没有触发渲染请求或付费回执。

对 arxiv.org 和各子域的受控读取在本进程内共用一条串行队列，包括跳转和重试。上次响应结束后至少等 3 秒才能开始下一次请求，等待计入原有超时。一个主机返回 429 时，一并暂停其他子域。外部渲染服务无法共用队列，因此不向它提交直接指向 arXiv 的网址。这项本地预防措施覆盖的范围比旧版接口条款更广。启用前仍须核算其他客户端和机器的合计用量。`tests/source-budgets.standalone.test.ts` 只用内存模拟响应。

### 同机进程共用请求额度

同一台机器上的进程需将 `AIHOT_DATA_DIR` 指向同一私有本地目录。GitHub API 和 arXiv [各用一把锁](../packages/backend/src/lib/source-slot.ts)。图片、跳转和重试等受控请求均需排队，读完或取消响应后才释放锁。排队计入原超时。后续进程会读取已保存的请求间隔和暂停时间，正常重启后仍然有效。外部渲染服务无法参与排队，因此不向其提交直接指向这两个服务的地址。

`source-budgets/` 仅保存时间戳和拒绝次数。写入中断或进程被强制终止时可能留下锁。此时保持暂停。移走残留锁前，先停止所有相关读取进程，核实未结束的请求，保留原状态和待写入文件，按较晚的期限等待。结果不明时先人工核对。不能仅凭锁的存续时间解锁。状态不可读时停止请求。

`tests/shared-source-budget.standalone.test.ts` 让独立进程只读取内存模拟响应。其他来源的暂停状态仍限于本进程。不同机器、不同运行目录、渲染服务内部请求和视频工具不在此范围内。仍需验证自动检查 robots 规则。[robots 规则](https://www.rfc-editor.org/rfc/rfc9309.html#section-1)不授予访问权限。先构建 Web，再用 `npm run test:standalone` 检验列表和跳转。用专属测试库运行 `npm test`，通过 `tests/error-page-extraction.test.ts` 和本地模拟服务核对正文读取。

关闭定时采集仍可手工预览。预览可能联网或计费。升级保留公众号信源编号和历史回执，停用 Dajiala 采集器。外部推送需单独配置令牌并确认材料授权。离线核查无需令牌或模型密钥。

百炼明确返回 `403 AccessDenied.Unpurchased` 时，默认结束这次请求。只有单独授权并设置 `DASHSCOPE_ACCESS_RETRIES_ENABLED=true`，才允许对此响应再尝试两次。每次都要复核预算并遵守原截止时间。该开关不会开启模型调用。付费结果未知时，始终由操作员调查后手工放行。

## 手工配对核查的来源

2026 年 12 月 28 日[另核对九份文件](disclosures.zh-CN.md)，涉及美国专利的著录项目、路易斯安那东区破产法院的招聘公告号和 NASA 的补给任务编号。仅记录编号、日期、原文位置和自行概括的阶段。[美国版权局](https://www.copyright.gov/help/faq/faq-protect.html)区分事实与表达方式。另查[美国专利商标局条款](https://www.uspto.gov/terms-use-uspto-websites)、[NASA 使用说明](https://www.nasa.gov/nasa-brand-center/images-and-media/)和实际托管方的权利约定。核查文件中不保留原文、图像、印章或个人资料。

[NASA 主站的 robots 文件](https://www.nasa.gov/robots.txt)允许通用组访问本次核对的公开路径。技术报告站、专利 PDF 托管站和法院网站的 robots 规则未能确认。手工核对不能作为自动访问或再分发许可。没有向采集目录增加信源。

[人工核对记录](disclosures.zh-CN.md)包括 2026 年 12 月 28 日追加的 8 份采购公告。[英国内阁办公室的公告使用说明](https://www.gov.uk/government/publications/procurement-act-2023-short-guides/buyers-and-suppliers-how-to-use-the-central-digital-platform-the-enhanced-find-a-tender-service-html)列明开放政府许可下的复用规则。[Find a Tender 条款第六节](https://supplierregistration.cabinetoffice.gov.uk/terms-of-use)和 [GOV.UK 条款](https://www.gov.uk/help/terms-conditions)列明复用范围和例外。按[开放政府许可](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)保留署名。只用公告字段和发布事实，排除个人资料、标志、第三方引语及另有权利约定的附件。[GOV.UK robots](https://www.gov.uk/robots.txt) 对部分路径和客户端有限制，Find a Tender 的 robots 未能确认。未启用自动访问。如另行授权接入，先查[官方开放采购数据](https://www.gov.uk/government/publications/open-contracting)和具体端点政策。
