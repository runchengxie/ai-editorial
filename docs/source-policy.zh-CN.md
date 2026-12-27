# 采集核查，2026 年 12 月 27 日

[English](source-policy.md) · [离线公告](disclosures.zh-CN.md)

保持自动化暂停。新增公告、讨论和视频复核命令只用本地授权文件。公开网址、订阅源或 robots 放行均不能单独证明使用权。本次只抽查指定路径，未启动自动采集或发布。

| 来源 | 核查结果与处理 |
| --- | --- |
| [SEC EDGAR](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data) | User-Agent 应注明机构和联系方式。公开上限为所有客户端合计每秒 10 次。优先考虑批量文件和更低的共享预算。本次两个 SEC 主机的 robots 均未得到可用响应，未启用在线接口。 |
| [上交所](https://www.sse.com.cn/home/legal/)、[深交所](https://www.szse.cn/application/laws/index.html)、[北交所](https://www.bse.cn/application/Licensing_unit.html) | 获取及转发前须核对用途限制和具体数据许可。三个 www 主机的 robots 分别返回 404、空白 200 和 403。均不据此推定自动访问许可。 |
| [哔哩哔哩](https://open.bilibili.com/agreement/developer-service)、[抖音](https://www.douyin.com/draft/douyin_agreement/douyin_agreement_user.html?id=6773906068725565448)、[知乎](https://developer.zhihu.com/content/order-agreement) | 抽查的 www 视频路径未被通用 robots 组禁止。知乎问答路径受限。开发者协议仅适用于获得授权的服务。不自动登录、提取或播放，只用授权本地字幕和笔记。 |
| [OpenAI News RSS](https://openai.com/news/rss.xml) | [robots 文件](https://openai.com/robots.txt)未禁止被查订阅路径。未确认批量存档或再发布许可。使用本地保存的 RSS 元数据与标题测试。 |
| [Research Desk RSS](https://runchengxie.com/research-desk-pages/feed.xml) | [本站 robots 文件](https://runchengxie.com/robots.txt)的通用规则允许该路径。手工保存了一份项目已公开的订阅文件用于本地测试。未访问条目链接。本次仅核对该订阅文件。 |
| 美国公司新闻站点 | [五个主机的政策核查](https://github.com/runchengxie/quant-alternative-data/blob/1933cc0a0a70a167a850b42b98b02294a2d736f2/docs/event-study.zh-CN.md)发现多种自动访问或复用限制。业绩发布只核对已有存档。新增访问前需逐站核对条款和归档许可。 |

仓库目录共 64 个 RSS、20 个 JSON、2 个网页列表，最短间隔 240 分钟，两个全文开关均关闭。这里只核对配置，尚未逐项确认其他端点的政策。启用前重新核查条款、实际主机及跳转路径、联系标识、允许字段、保留期限、删除和下游使用权。遇到拒绝访问、验证挑战、权限不清或撤回即停止。不得换账号或线路绕过拒绝。

HTTP 层限制响应大小和超时，跳转时检查目的地，受保护请求不得跨源。列表 GET 在符合条件的临时错误后最多重试一次。429 或带 Retry-After 的错误会停止重试，本进程暂停初始和最终来源的后续列表请求。等待时间缺失或无效时默认 60 秒。该机制不覆盖已发请求、其他进程、中间跳转、正文和已有视频工具。尚未验证共享限流、持久化冷却或统一 robots 强制检查。复核前保持停用。可运行 npm run test:standalone 复查 listing-fetch 和 http-redirects。

## 手工配对核查的来源

首组人工核对六份公开材料，随后另查两份采购公告。[Find a Tender 条款第六节](https://supplierregistration.cabinetoffice.gov.uk/terms-of-use)和 [GOV.UK 条款](https://www.gov.uk/help/terms-conditions)列明复用范围和例外。按[开放政府许可](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)保留署名。只用公告字段和发布事实，排除个人资料、标志、第三方引语及另有权利约定的附件。[GOV.UK robots](https://www.gov.uk/robots.txt) 对部分路径和客户端有限制，Find a Tender 的 robots 未能确认。未启用自动访问。如另行授权接入，先查[官方开放采购数据](https://www.gov.uk/government/publications/open-contracting)和具体端点政策。
