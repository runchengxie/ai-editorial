# 编辑信源

[English](editorial-sources.md)

杂志任务以 `configs/industry/sources.json` 为准。86 条配置中有 5 条停用、81 条启用。2026 年 12 月 28 日[离线核查](source-policy.zh-CN.md)时，75 个起始网址通过筛选。另有 5 条 BestBlogs 桥接源待确认许可，1 条 SEC 订阅源待核对客户端身份和共享请求限额。自动采集保持关闭。

## 覆盖范围与发现目录

| 方向 | 新增或启用的来源 |
| --- | --- |
| AI 产品与研究 | Google AI。通过 Alan Turing Institute 维护的 RSS 桥接获取 Claude News、Anthropic Research、Cohere、Ai2、AISI、Mila。Ahead of AI |
| 金融与数据工作流 | FactSet Insight、OpenBB 版本、Databricks、Polars 版本，以及按主题筛选的 R-bloggers |
| 开发工具 | 原有13个版本接口。Codex、Claude Code、Pydantic AI、LangGraph、LiteLLM、pandas、Docling、MarkItDown、Unstructured、MCP Python、LlamaIndex、Streamlit、VS Code |
| 中文资讯 | IT之家、爱范儿、极客公园。BestBlogs 桥接的机器之心、新智元、晚点AI、硅星人Pro、智谱。已有量子位 |
| 工程与精选 | 按主题筛选的 Cloudflare。Last Week in AI |

发现目录包括 [BestBlogs 文章 OPML](https://github.com/ginobefun/BestBlogs/blob/main/BestBlogs_RSS_Articles.opml)、[公众号 OPML](https://github.com/ginobefun/BestBlogs/blob/main/opml/bestblogs_wechat2rss_opml_all.opml)、[Turing AI RSS](https://github.com/alan-turing-institute/ai-rss-feeds)、[Engineering Blogs](https://github.com/kilimchoi/engineering-blogs)、[AI4Finance 资源](https://github.com/AI4Finance-Foundation/Awesome_AI4Finance)。这些是候选目录，不是整批导入或内容转载授权。优先保留原始发布者与原文链接，不绕过付费墙，site_fulltext 与 syndicate_fulltext 仍关闭。

Mistral 保留原信源 ID，将旧地址替换为 Turing 维护的订阅。综合中文与厂商博客按 `configs/industry/magazine.ts` 的 AI、数据工作流规则筛选。来源与发布者限额、读者方向轮换避免高频内容挤占整期。URL 与较长相同标题可确定性去重，真正的事件合并仍由模型处理。

## 访问与原始日期

杂志任务支持现有受保护采集器的直接 RSS、HTML 和 GET GitHub 版本 JSON。已观察到匿名共享 IP 限流，因此任务从已有指定凭据文件读取 GitHub 凭据到进程环境，用于公开版本接口。现有采集器仅向固定 GitHub API 发送凭据，继续执行同源重定向约束。没有复制凭据或增加付费采集服务，Codex 子进程不接收 GitHub、数据库和 API 凭据。通用持续采集器仍需独立明确配置，本次不为其隐式配置认证。

版本来源使用原始 published_at，并排除预发布。不拿 Atom updated 替代发布时间。Vercel 的 Atom 可解析100条，但实际解析器找不到 published，因此暂停。其余暂停项是 Lilian Weng、arXiv AI、FinGPT 版本、FinRobot 版本。arXiv 单次返回717条，需要另行制定相关性和数量规则。低频金融项目作为候选保留，不计入活跃新闻覆盖。

五个公众号桥接最初抽测返回403，随后在保存响应回放和真实生产采集器复测中均能解析10条带日期的记录，因此据此启用，但稳定性依赖第三方。个别失败会跳过，仍保留50%的信源健康度门槛。本次 The Decoder 返回403，保留原有配置状态，不因一次失败直接停用。

## 验证与限制

真实公开响应在关闭外网连接的条件下经过实际 RSS、HTML、JSON 解析器回放。GitHub 匿名接口限流后，使用已有指定 CLI 账号保存公开版本响应。此前66个启用来源中，除一项临时失败外均产生带日期条目。同一批资料下，原选材选择日报8条、周报16条。新选材选择日报30条、覆盖20源，周报60条、覆盖33源。这些数值记录列表选材结果。正文提取、事实核对和成稿数量需要分别验收。基线排除已失效的旧 Mistral 地址，仅在改进后计入替代源。完整响应、对照与验证记录存于 DATA_ROOT/research-desk/evaluations/source-expansion-20261118，不进入 Git。

通用持续采集器首次导入每源最多 2 条。按 75 个通过筛选的来源计算，首次最多 150 条。后续运行不受这一每日上限约束。杂志另有候选数量限制，日报最多 30 个、周报最多 60 个，并按用途限制私有正文长度。每期调用一次 Codex，滚动 24 小时最多 3 次。单次材料变长会增加订阅额度消耗。详见[杂志运行说明](magazine.zh-CN.md)。

## 应用方式

定时杂志直接读取正式代码版本里的信源文件。独立的 v1 兼容构建仍只读取 RSS、HTML。通用后台和持续采集流程可用 `scripts/seed.ts` 插入缺少的 ID，但不会覆盖已存在的启用状态、配置或频率，需要明确更新已有后台记录。本次不启动持续采集 worker。私有设置留在 CONFIG_ROOT，生成数据留在 DATA_ROOT。

## 财务工作流试刊

新增 [AlphaSense 原生 RSS](https://www.alpha-sense.com/feed/)、[EdgarTools 版本](https://github.com/dgunning/edgartools/releases)、[Arelle XBRL 版本](https://github.com/Arelle/Arelle/releases)和 [dlt 版本](https://github.com/dlt-hub/dlt/releases)。2026年11月18日真实检查中，四者均返回带日期的公开材料。针对11月9–15日完整周，采集器从 EdgarTools/Arelle 取得4条新增财报证据，与之前保存的47条材料合并后，共51条候选、28个来源。AlphaSense 最新文章为11月6日，dlt 最新稳定版本为10月29日，均未伪装成当周新闻。

两个财报工具即使标题只有版本号，也归入投研。明确的 XBRL、10-K 和财务报表工作流可被发现，指定金融出版方的订阅摘要也可帮助判断。泛金融公司的数据中心和诉讼新闻仍归综合。既有轮换、来源上限、数字与引用校验和模型预算不变。部分猜测的 RSS 地址返回404，Daloopa 路径返回普通 HTML，Bloomberg/Snowflake 返回403，因此未加入。原始响应和带日期的试刊材料留在 Git 之外。参见[单期成稿验收](magazine.zh-CN.md#单期成稿验收)。

## 11月18日补充的研究与工程素材

11月18日新增9个免费来源，当时目录共84个来源，其中79个启用、5个暂停。

| 来源 | 用途与限制 |
| --- | --- |
| [arXiv API](https://info.arxiv.org/help/api/user-manual.html) | 单条定向查询覆盖金融、文档与表格AI研究，只读摘要及初次发布日期，不抓PDF。原有泛AI订阅仍暂停。 |
| [Hacker News / hnrss](https://hnrss.org/) | 使用非官方免费桥接发现至少50分的帖子，每次最多核验8篇原文。转帖时间不作为原文日期。 |
| [Interconnects](https://www.interconnects.ai/feed) | 研究与产业评论，保留作者归属。 |
| [ClickHouse](https://clickhouse.com/rss.xml) | AI与数据工程，每次最多核验4篇原文日期。 |
| [LangChain](https://www.langchain.com/blog/rss.xml) | 智能体工程与评测，每次最多核验8篇原文日期。 |
| [Sebastian Raschka](https://sebastianraschka.com/rss_feed.xml) | 架构分析与技术阅读。 |
| [Netflix TechBlog](https://netflixtechblog.com/feed) | 按AI与数据主题筛选工程实践。 |
| [GitHub工程博客](https://github.blog/engineering/feed/) | 按主题筛选开发工程。 |
| [Google Developers](https://developers.googleblog.com/feeds/posts/default/) | 工程内容。无日期条目须核验原文，每次最多4篇。 |

论文和社区发现各占有界候选通道，日报各最多2条、周报各最多3条，仍受30/60条候选及发布者上限约束。综合信源可通过标题、摘要或所带正文的前2000字符判断相关性。成稿须区分论文、工程实践和产品公告，不能把论文摘要写成已验证的生产能力。订阅源的更新频率和当期主题决定可用素材数量。

针对11月9–15日，把旧51条材料和新增已核验内容合并后，得到64条独立材料，自动选择保留60条。LangChain有4篇文章虽然RSS日期较新，但原文发表于8月或10月，已排除。新增有效材料包括财报电话会前视偏差、交易智能体评测、文档向量研究，以及工程案例。原生采集得到11条可用材料，来自新增9个来源中的5个。首次安全采集检查有6个成功，HN、LangChain和Google有瞬时失败。公开响应回放与真实采集结果分别记录，不能据此声称全部来源持续可用。Netflix原文页返回403，使用公开RSS正文，没有绕过访问限制。

本地验收版从已保存的8篇重点、16条快讯扩充为12篇重点、25条快讯，引用45篇文章、覆盖28个具名来源。这是基于真实材料的编辑扩充，没有新增Codex生成调用。新提示词目标仍需未来在预算允许时实测。引用、数字、结构以及双语阅读器和浏览器检查记录保存在 `DATA_ROOT/research-desk/evaluations/broader-news-20261118`。稿件已于11月18日手动发布，定时生成仍暂停。发布产物与部署证据见[项目状态](project-status.zh-CN.md)。


## 2026年11月19日的可用性检查

本次分别检查列表、原始日期和文章正文。现有杂志环境没有配置 `EGRESS_PROXY_URL`。Google Research、Hugging Face、Import AI和Google Developers的直连守卫请求超时。Microsoft Research返回10条有日期的记录。同一批原生地址经主机现有系统代理的独立curl诊断均返回HTTP 200。仅在单条命令中测试守卫代理路径时，前述四个来源改为连接重置。信源地址保持不变，代理设置和凭据均未修改。

抓取的公开响应经本地测试服务器送入实际RSS解析器。Google Research得到100条有日期的记录，Hugging Face得到913条，Import AI得到20条并提供20篇订阅正文。Google Developers得到20条记录，均缺少原始发布日期，仍需按既有上限核验文章日期。这些结果证明原生订阅有效，并定位到网络连接问题。四个失败主机的实时正文读取尚未恢复。

运行 `node scripts/magazine/probe.ts --help` 可查看有上限的诊断命令。默认检查上述五个来源，每个来源最多读取一篇文章，沿用守卫读取器并设置 `paidFallback: false`。输出包含嵌套的连接错误码、有日期记录数量和正文长度。脚本不调用模型，不发布内容。将JSON输出重定向到仓库外的评估目录。脚本沿用应用现有出口设置，不会自动继承系统代理。

## 结构化财务披露来源

[SEC 结构化披露办公室公告](https://www.sec.gov/structureddata/article/announcement.rss)列出 EDGAR、Inline XBRL、校验和财务报告分类标准的通知。此源已[暂停读取](source-policy.zh-CN.md)。此前一次核查得到 25 条有日期的记录，从有关查看器渲染问题的指引中提取出 726 字正文。[SEC 开发者资源](https://www.sec.gov/about/developer-resources)说明了申报记录和提取后 XBRL 数据的 JSON 接口，可供后续报道核验。本次未加入批量公司申报订阅。

[XBRL International新闻](https://www.xbrl.org/news/feed/)补充报告标准和机器可读财务数据材料。原生新闻订阅经现有系统代理返回HTTP 200，实际解析器回放得到10条有日期记录，其中9条附带订阅正文，最新日期为11月16日。首页订阅的文章较旧，因此配置采用新闻归档订阅。直连守卫请求在本次检查中仍然超时。主题筛选保留财务数据或AI工作流线索，继续执行来源和出版方数量上限。该来源启用后可在网络可达时读取，持续可用性仍待观察。

EDGAR、iXBRL、GAAP和IFRS分类标准、业绩电话会工作流可进入金融栏目。电话会材料仍需来自有原始日期的研究或工程实践来源。本次未接入逐字稿订阅，免费逐字稿的完整覆盖尚未建立。公开来源目录、[SEC结构化数据指引](https://www.sec.gov/data-research/structured-data)和既有申报工具版本可支持进一步核验。原始响应和诊断JSON保存在仓库外的source-reliability评估目录或 `/tmp`。

刊物和诊断脚本读取正文时设置 `includeCover: false`，跳过封面验证引起的数据库查询和额外页面读取。普通文章采集保留现有封面处理。
