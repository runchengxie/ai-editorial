# Research Desk 开发计划

[English](todo.md) · [本地检索](research-search.zh-CN.md) · [采编操作](magazine.zh-CN.md)

## 能否还原截止时点已知的信息？

- [ ] 从[公告档案](disclosures.zh-CN.md)离线回放连续 30 个自然日。固定信源名单、截止时间、时区和代码版本。按来源统计去重条数、重复、更正、解析失败和缺回执天数。仅对时间有效的记录报告收取延迟中位数和第 95 百分位数，并列出有效对数。自动采集和发布保持暂停。
- [ ] 按来源和事件类型分层抽取最多 100 条，记录随机种子并包含被拒记录。两人对照原文独立标注产品、阶段、数量和日期。记录分歧和裁决，按字段统计精确率、召回率、缺证据数和缺乏依据的交付判断占比。
- [ ] 中断回放后续跑并重跑，与连续运行逐项核对事件编号、版本和原文引用。重复事件和历史视图中越过截止时间的证据均须为零。离线吞吐量与线上可用率分开报告。

先回答一个问题。供应商公告、客户表态和视频中的「投产」，能否证明具体型号已交付？第一轮交付是一张附原始依据、能按当时版本复查的公司事件表。AI 资讯继续作为一个栏目。简报自动采集和发布保持暂停。

[公告索引、讨论和审核](disclosures.zh-CN.md) · [采集政策核查](source-policy.zh-CN.md)

先看[离线证据核查](disclosures.zh-CN.md)。五份 Blackwell 摘要区分了投产表态、送样和系统交付，首次记录均晚于 2025 年 3 月 1 日 00:00 UTC。[20 次半导体公司业绩发布](https://github.com/runchengxie/quant-fundamental-research/blob/main/docs/event-study.zh-CN.md)涉及 10 家美国公司。按现有存档，发布后首次开盘可用的记录为零。只有 6 条资料齐全，原件都是首次开盘后才收到的。仍需核对产品交付覆盖率和样本外效果。

## 当前能力与分工

- [x] 用本地模拟响应[核查信源限流](source-policy.zh-CN.md)，覆盖跳转、排队、详情页元数据、正文和备用 Markdown。读取遭拒或中断后，不再转交付费渲染服务。在 DNS 查询前暂停 5 条 BestBlogs 桥接源和 1 条 SEC 订阅源。共用本机运行目录的进程按服务分别排队读取 GitHub API 和 arXiv，arXiv 至少间隔 3 秒。跨机器协调和自动检查 robots 仍待验证，自动采集保持暂停。

- [x] 在内部采编台[审阅企业证据](company-events.zh-CN.md)，按截止时间对照不同版本的字段值和反证，用完整历史的校验值核对研究输入。摘录和备注留在本机。

- [x] [完整导出主张版本](company-events.zh-CN.md)，避免把可能漏掉更正的查询结果交给研究端。[一份公告关联两只证券](disclosures.zh-CN.md)时只计一次。公告存档端保管回执，工作台维护主张和反证，研究端独立管理样本、交易日历和结果。

- [x] 引擎能检索本地授权文件，按平台与截止时间筛选，标记重复文本，查看同一视频里时间重叠的片段。它不能自动判断两篇报道是否同源。
- [x] 公开阅读站独立维护双语阅读、归档、HTML 导出与 RSS。它不读取内部笔记。更名后源码目录改用 research-desk，既有数据、配置、数据库标记和服务名称继续使用 ai-editorial。旧 JSON 客户端需切换到 [新地址](https://runchengxie.com/research-desk/editions.json)。
- [x] 五份 Blackwell 披露的手工摘要已用于本地回放。无截止时间命中五份，截止至 2025-03-01 UTC 命中零份，因为首次记录在其后。只验证时间过滤，不能当成历史覆盖或自动抽取成绩。

## 第一轮 · 可复核的公司事件

- [x] **E1 · Research Desk。** [本地事件表](company-events.zh-CN.md)支持稳定编号、逐字段依据与反证、时间精度、去重及追加更正。五份手工摘要分别保留两次投产表态、一次送样、一次量产系统交付和一次服务器交付。缺可用时间的版本只供查阅。
- [x] **B1 · Bilibili Research，独立维护。** 用可选文件交接字幕、语音和画面文字。保留视频编号、分集、时间码及取样上限。导入两次只算一次。单独测试自然语言追问、回跳原片和证据不足时的回答。引擎不依赖平台登录或指定模型。
- [ ] **S1 · 多平台资料工具，独立维护。** [公开 RSS](https://runchengxie.com/research-desk-pages/feed.xml) 一次快照中的 4 条记录全部匹配，重复导入新增零版。[离线交接](disclosures.zh-CN.md)按平台和原网址保留版本。笔记和订阅指向同一网址只计一次，删除转载仍保留已知出处。两种字幕格式、删改、缺时间和断源已有合成测试，仍需获准使用的知乎笔记和抖音字幕进行真实复核。
- [x] **E2 · Research Desk，依赖 E1。** 已支持沪深北公告和美股 SEC 文件的本地索引。港日披露需另核许可、编号和时区。维护证券代码有效期、公司别名和子公司关系。测试同名公司、改名、补充公告及缺正文。查询已有索引不能触发下载或模型调用。

## 第二轮 · 尽调与研究输出

- [x] **E3 · E1 + E2。** [配对核查](disclosures.zh-CN.md)在首组材料中找到 5 对已知关联中的 3 对。新核对的 8 份公告有 7 对已知关联，补入公告明载的采购流程编号后，从找回 1 对提高到 4 对。另 3 对涉及合同完结，缺少标包号。未授标的决定单独保留。候选、验收和提前终止仍用模拟资料测试。
  - [x] 用九份公开文件[核对专利申请与授权、招聘和供货编号](disclosures.zh-CN.md)。程序判为相同的 3 对、分开的 6 对与一人记录的判断一致。项目编号相同也不会把不同类别的事项归为一组。
  - [ ] 另请一人独立标注新项目，检验漏配。用当时保留的买卖双方资料核实交付阶段后，再考虑纳入历史研究。
- [x] **E4 · E2 + S1。** 将讨论热度、独立来源数量和事实状态分列。给一篇公告添加十份转载，独立证据数应不变。追加澄清只影响澄清后的版本。
- [x] **P1 · Research Desk Pages，依赖 E1。** 内部先做公司时间线、反证及待核实问题。公开端只读取审核过的投影。测试隐私字段、旧版本、过期输入、双语链接与 RSS。数据失效时保留上一次成功站点。[双语阅读站预览](https://github.com/runchengxie/research-desk-pages/pull/10)已通过，未启用事件发布。
- [ ] **Q1 · 另类数据研究，依赖 E3/E4。** 对接[既有任务](https://github.com/runchengxie/quant-fundamental-research/blob/main/docs/todo.zh-CN.md)中的 R3。[时点工具](https://github.com/runchengxie/quant-fundamental-research/pull/71)和[回执核查](https://github.com/runchengxie/quant-fundamental-research/pull/73)使用明确列出的交易日。评估前[冻结样本、回执历史和日历](https://github.com/runchengxie/quant-fundamental-research/pull/90)。[40 份年报](https://github.com/runchengxie/quant-fundamental-research/blob/main/docs/annual-evidence.zh-CN.md)提取出 48 条主张，均缺经核实的历史回执。先核对交付事件的缺失、修订和延迟，再做样本外增量检验。建议先覆盖一个行业，扩展到全市场十年后再评估十五年。禁止倒填从未保存的版本。
- [ ] **Q2 · 全球市场研究与回测引擎，依赖 Q1。** 宏观初值、海外市场及跨资产行情独立维护。按实际公布时间对齐。回测只接收研究项目生成的带时间戳指令。[交易日对照](https://github.com/runchengxie/global-market-research/pull/143)已通过跨市场假日、停牌、成本和延迟一交易日的合成测试。[回放核查](https://github.com/runchengxie/global-market-research/pull/145)要求提供原日历、单独保存的研究清单和指定截止时间的报告，不含截止时刻。沪市与纳斯达克的 8 组合成对照均复现原结果。真实重放仍缺当时留存的输入。

## 验收资料

对照英伟达的[2024-05-22](https://investor.nvidia.com/news/press-release-details/2024/NVIDIA-Announces-Financial-Results-for-First-Quarter-Fiscal-2025/), [2024-08-28](https://investor.nvidia.com/news/press-release-details/2024/NVIDIA-Announces-Financial-Results-for-Second-Quarter-Fiscal-2025/), [2024-11-20](https://investor.nvidia.com/news/press-release-details/2024/NVIDIA-Announces-Financial-Results-for-Third-Quarter-Fiscal-2025/), [10-K](https://www.sec.gov/Archives/edgar/data/1045810/000104581025000023/nvda-20250126.htm) 和 [Dell](https://investors.delltechnologies.com/_assets/_f8845744f4a59f14bbbc72a050268bfe/delltechnologies/db/3595/34516/webcast_transcript/DELL_Q4FY25_Earnings_Transcript.pdf#page=3). 10-K 给出开始交付的财季，不能推算单日销量。

## AIHOT 社区代码阅读清单

2026-12-26 美东时间，[上游](https://github.com/KKKKhazix/AIHOT/commit/7c87fefbe9b576dad74efbbccf8a69a7207bfd01)显示 2,868 个分支，公开列表返回 2,864 个。181 个默认分支头不在上游主线历史中，含本项目。抽查 33 个候选的变更，选出下列 14 个。未运行第三方项目。链接固定到查阅版本。

| 代码 | 任务 | 可尝试的做法 |
| --- | --- | --- |
| [anzchy/VCHOT](https://github.com/anzchy/VCHOT/blob/6e28452e8a060268a77fa0f165a1cfcba299f14f/modules/funding/backend/evidence.ts) | E1 | 融资金额、轮次、披露日分别绑定出处，修订保留前值。 |
| [lamzw3968/AIHOT-A-Share](https://github.com/lamzw3968/AIHOT-A-Share/blob/c779db15808da30b977de5e83a6b1d92e01ad609/packages/backend/src/events/topic-heat.ts) | E4 | 按来源组算题材关注度，核验状态单列。 |
| [HaKuLaMeTAT/AIHOT](https://github.com/HaKuLaMeTAT/AIHOT/blob/449f4d41cc7cbea13c29ed62989d07e16f2d9377/packages/backend/src/publication/stock-announcements.ts) | E2 | 按市场、代码和日期查询公告，不在查询时解析 PDF。 |
| [EvanCaoJt/caoqiankan](https://github.com/EvanCaoJt/caoqiankan/blob/ee5dfc43bbd180dc671128bbeb7774cd1eea1c8d/tests/sec-filing-body.test.ts) | E2 | 测试申报编号、附件和目录页，区分正文缺失与未披露。 |
| [axiom-wang/AIHOT](https://github.com/axiom-wang/AIHOT/blob/8a355cdbc1ed2f55ae7f361feef762749fccda3a/modules/tender-watch/backend/match.ts) | E3 | 按标包、地区和项目辨认更正、取消和后续合同。 |
| [longxiaohai92/AIHOT](https://github.com/longxiaohai92/AIHOT/blob/c2fc8f4382f31c3f864df27d08ee877d94d600d4/modules/watch/tests/watch.standalone.test.ts) | E3 | 分开法律主体、专利阶段和分析师判断。 |
| [xpsmsn/AIHOT](https://github.com/xpsmsn/AIHOT/blob/9db07bb214979761a7a19ddc274e63999b618fe2/packages/backend/src/sources/dates.ts) | S1 | 处理无时区时间，增加跨午夜和夏令时样本。 |
| [JoeyMa-zh/FinanceHot](https://github.com/JoeyMa-zh/FinanceHot/blob/a15e610efb00178a43b2511ceb6285a93c80da1f/modules/market-today/calendar.ts) | Q2 | 保留宏观日历首次发布与后续修订。 |
| [YiMuYouming/ym-short-term-hot](https://github.com/YiMuYouming/ym-short-term-hot/blob/4f381feab8e8ef1f4d18655bfd0567e2e24de9e6/modules/short-term-radar/web/radar-route.tsx) | P1 | 从题材进入个股详情，显示历史成分。 |
| [yy7054wyq5/AIHOT](https://github.com/yy7054wyq5/AIHOT/blob/ea2dcc577b9832341aafad88caf1e668414e1a39/modules/watchlist/lib/relevance.ts) | E2 | 用产品名扩展公司检索，检查同名误配。 |
| [lvchenyang/AIHOT](https://github.com/lvchenyang/AIHOT/blob/92d3041225ccfc6df4c119b5064bff47dc1a663c/tests/vision-body.test.ts) | B1 | 核对正文配图的表头、单位和图片位置。 |
| [accelizero/AIHOT](https://github.com/accelizero/AIHOT/blob/7de279024a448b460ef75ef0ec42b301f2821346/scripts/youtube_asr_sync.py) | B1 | 分离转写任务，验证重复导入。 |
| [duguwuji/rfidhot](https://github.com/duguwuji/rfidhot/blob/6353d3e074b713e9f1bfe36554aa92c4dfafdafb/tests/sources.test.ts) | S1 | 用新旧页面结构监控采集缺失。 |
| [HoraceLuBFA/FilmTechNews](https://github.com/HoraceLuBFA/FilmTechNews/blob/80bf4378484ba26c94f1910a1027f9ea538f96fc/apps/api/src/routes/feeds.ts) | P1 | 周报只列变化、撤回和未决项。 |

## 其他开源项目

仅作设计参考。引入依赖前核对许可、数据授权、维护成本，并在同一批材料上与已有方法比较。

| 项目 | 任务 | 试验 |
| --- | --- | --- |
| [dgunning/edgartools](https://github.com/dgunning/edgartools) | E2 | 对照 SEC 附件编号、XBRL 单位和修订。 |
| [DIYgod/RSSHub](https://github.com/DIYgod/RSSHub) | S1 | 每个来源独立路由与样本，失败不等于零条新闻。 |
| [zotero/translators](https://github.com/zotero/translators) | S1 | 分开页面识别、字段提取和样例测试。 |
| [docling-project/docling](https://github.com/docling-project/docling) | E1 | 检验跨页表格及页码定位。 |
| [opensanctions/nomenklatura](https://github.com/opensanctions/nomenklatura) | E2 | 抽查实体合并与拆分，保留人工裁决。 |
| [ICIJ/datashare](https://github.com/ICIJ/datashare) | E1 | 比较全文命中与原始文档上下文。 |
| [openbq-org/OpenBB](https://github.com/openbq-org/OpenBB) | Q1 | 对不同供应商的同一指标检查口径差异。 |
| [dagster-io/dagster](https://github.com/dagster-io/dagster) | Q1 | 跟踪批次依赖和分区重跑，先用清单验证。 |
