# 核对本地公告与讨论

[English](disclosures.md) · [企业事件](company-events.zh-CN.md) · [采集核查](source-policy.zh-CN.md)

在仓库外将下列模拟索引保存为 catalog.json。命令只在内存中校验和筛选本地 UTF-8 文件，每份最多 2 MiB，不访问数据源。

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

- 市场选 SSE、SZSE、BSE 或 SEC。保留原公告编号，美股使用带连字符的申报编号。保留附件编号及已存正文的 SHA-256。补充公告用新编号，amends 指向原件。可按 --issuer、--name、--parent 查询。主体区间含首尾两天，改名、换代码和母公司变更分别拆段。身份有歧义时保留未确认状态。保存旧索引，按实际时间填写映射和公告的观察时间。缺发布时间的公告不参加截止时间查询。
- 同一份内地公告关联多只证券时，每个代码填一行。只有 `code`、这条关联的 `seen` 和可选的 `index_sha256` 可以不同。保留代码前导零。[公告存档](https://github.com/runchengxie/quant-fundamental-research/blob/main/docs/filings.zh-CN.md)负责保存索引页回执。索引页摘要只标识该页，正文另用 `body_sha256` 标识。公告内容冲突、同一代码回执冲突、同一 SEC 申报编号对应多个代码都会报错。
- 查询返回一份公告，`securities` 列出当时可见的全部关联。代码、名称和母公司条件必须同时匹配同一条关联。顶层代码和主体取最早观察到的匹配项，同一时刻按代码排序。任一可见关联的主体待核时，整份公告暂不参与项目和融资归组。多一个代码不会多算一份证据。
- 按主体、事项类别、地区、项目和标包分组。阶段支持 tender、candidate、award、no_award、contract、acceptance、completion、termination、patent_application、patent_grant、hiring 和 supply。公告明确决定不授标时用 `no_award`，合同正常完成用 `completion`。验收和提前终止须有直接依据。缺标包时单列未知。融资用 `{"type":"funding","deal":"D1","currency":"USD","amount":"100","round":"A"}`，缺项填 null。逐项对照关联的 E1 依据核实冲突。分组编号由人工指定。合成测试将六个阶段归在一起，另一个标包分开，未知一条，两份融资报道归为一轮。无法由此估计真实误判率。
- 传入 [S1](https://github.com/runchengxie/social-media-research) 导出或 `{"schema":"social-snapshots.v1","records":[],"outages":[]}`。与 E1 来源网址精确匹配，已知转载填写 origin。来源数以 E1 引用为起点，缺少社媒原帖仍按原始出处去重。循环转载无法确认出处，删除的帖子不计入讨论。独立性仍需人工核对。十次转载增加十次讨论，原始出处数不变。争议状态只随 E1 版本改变。待核实项列出日期、正文、摘要和反证问题。
- 本地审核文件示例为 `{"schema":"event-review.v1","approved":true,"as_of":"2026-02-03T00:00:00.000Z","items":[{"id":"demo-01","sha256":"REPLACE","source":"https://example.org/notice","en":"Trial","zh-CN":"试用"}]}`。换成真实 UTC 审核时间、最新主张摘要和原始依据中的 HTTPS 网址，不带查询或片段。E1 示例仅有标签，需追加含网址的版本。审核者须检查公开措辞和使用权。文件记录人工批准，不提供身份认证，24 小时后失效。Pages 投影仅含双语文案、来源、可用时间和争议标记。命令不发布内容。

离线评估匹配时，第一条命令可加 `--pairs labels.json`，传入人工判定，例如 `[{"left":"notice-1","right":"notice-2","same":false}]`。audit 分别统计误合并、漏合并和无法确认的配对。不得将评估标签用于历史特征。

### 跨平台重放社媒版本

使用[社媒研究工具](https://github.com/runchengxie/social-media-research/tree/f4600b3fa3a2b998ec9603545ff63c63508497ac)的完整 `social-snapshots.v1` 导出。该工具管理本地原件和平台版本，Research Desk 在指定时点核对转载关系。一个版本由平台、原网址和版本号共同确定。同一时刻可以用不同的时区偏移表示。若同一版本的记录互相冲突，或同一平台同一网址的观察时间随版本倒退，程序会停止核对。

笔记和订阅同时指向一个网址，讨论数只加一，平台列表保留两者。删除记录只取消对应平台的提及，未注明出处时保留上次已知的转载关系。缺时间的内容不参与重放。引用的链接存在循环转载或多个相互矛盾的出处时，待核项中会出现 `check_social_attribution`。无法确定出处的链条不计入讨论数或独立来源数。只有 E1 证据能改变争议状态。

将 `SOCIAL_MEDIA_RESEARCH_CHECKOUT` 设为可信的社媒工具仓库绝对路径，使用 Python 3.11 或更高版本。默认执行 `python3`，也可通过 `PYTHON` 指定解释器。在 Research Desk 中运行 `node --test packages/editorial-workbench/tests/social-handoff.ts`。测试会生成临时模拟笔记、RSS、SRT 和 VTT，调用离线导出程序。四个截止时间的讨论数依次为 0、1、2、1，独立来源始终为 1。测试无需登录，不能证明已接入真实平台。

### 用 RSS 快照核对截止时间

按条目原链接比对。2026 年 12 月 27 日手工保存的[阅读站 RSS](https://runchengxie.com/research-desk-pages/feed.xml) 里，4 个链接仍指向旧站。S1 保留了链接、标题、条目日期和首次观察时间。重复导入新增零版。E4 在首次观察前 1 毫秒查到零次提及，观察时刻按原链接各查到一次。换成新站地址，4 个都无法匹配。认定同源前还需核对跳转和转载关系。

平台、网址、内容和出处相同，发布时间只改变时区写法时不增加版本。时间须带时区，小数部分最多三位。缺日期或时区的条目不计入历史。简报日期不能代替引用公告的发布时间。

## 不预填融资编号的配对核查

有权使用的采购公告和新闻可以单独复核。把模拟报告保存为 reports.json，另将 `[{"left":"a","right":"b","same":true}]` 保存为 pairs.json。两个文件都放在 Git 外。第一条命令会建议匹配一对，第二条对照标签计分。命令不会写入关联关系。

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

每条提及填写稳定编号、已确认的主体（采购场景用采购方）、规范的 HTTPS 文档地址和单独的位置。day 按复核时区填写报道日期，未知填 null。observed 记录复核时间。每次核对 2 至 100 条提及。这里只评测匹配，历史筛选仍用 E1 的真实时间和版本。

- 同一主体、同一类型的不同文档两两配对，每对只算一次。阶段分开记录。只有 `--reports` 下的采购记录允许把原文未写的项目参考号 `project` 或地区 `region` 填成 `null`。保留这两个键，程序在 `missing` 里列出缺项。公告索引仍要求填写两项的值。
- 对于 `project` 记录，双方都没有采购流程编号（OCID）时，按项目参考号、地区和标包比较，统一大小写、空格与 Unicode，保留前导零。三项缺一则待核，不能用合同序号补标包号。
- 采购公告明载[采购流程编号（OCID）](https://standard.open-contracting.org/latest/en/schema/identifiers/)时，才在报告的 `subject` 中加上该字段，例如模拟值 `"ocid":"ocds-a12b34-Example-A"`。工具只检查格式和 240 字符的长度上限，不联网核实发布者或编号。合同序号和页码保留在 `location` 中。
- 任一方提供 OCID，程序就用 `scope: "procurement_lot"` 标明只核对[同一采购流程中的同一标包](https://extensions.open-contracting.org/en/extensions/lots/master/)。双方的 OCID 和标包号都要齐全，缺一项则 `match` 为 null。四个编号齐全时，即使地区或项目参考号缺失也能判断。标包号去除首尾空格后，两种编号都逐字比较，区分大小写。即使 `match` 为 true，仍应查看 `differences` 中的地区和项目参考号变化。不能据此合并合同或累计金额。
- 融资可把 subject 换为 `{"type":"funding","currency":"USD","amount":"12000000","qualifier":"exact","round":null}`。金额用货币基本单位，未知字段填 null。qualifier 取 exact、over、under、approximate，缺金额时填 null。报道日期相隔最多 31 天时，只有币种相同、正数金额精确相等且已知轮次不冲突才判为同一轮。相隔更久时，只有明确轮次不同或同币种的精确金额不同才判为不同轮。其余待核。这一规则不能可靠识别追加融资或金额相同的相邻轮次。
- 人工判断可填 null。缺标签和判断为 null 都计入 unlabelled。unknown_pairs 表示有标签但程序未判定，checked 只计有标签且程序给出判断的配对。两种核查都拒绝自配对、重复或反向重复的标签。报告模式还会拒绝范围外标签。逐对查看 differences、missing 和 match，不经第三条材料传递合并。

### 核对专利、招聘和供货编号

在 `--reports` 中，按下表的合成示例填写每条记录的 `subject`。先确认主体，比较双方使用同一类型。公告索引不接受这三种新格式。

| 示例 | 编号相同时能核对的范围 | 可填阶段 |
| --- | --- | --- |
| `{"type":"patent","stage":"patent_application","office":"US","application":"12/345,678"}` | 同一主体在同一专利局的同一份申请 | `patent_application`、`patent_grant` |
| `{"type":"hiring","stage":"announcement","notice":"VAC-01"}` | 同一雇主的同一份招聘公告 | `announcement`、`amendment`、`withdrawal` |
| `{"type":"supply","stage":"dispatched","supplier":"Seller","program":"Cargo","reference":"01"}` | 同一买方、供应商和计划下的同一供货编号 | `planned`、`dispatched`、`arrived`、`accepted` |

保留所有键，标识未知填 `null`。不要填写 `N/A` 或 `unknown` 等占位符，也不要带入不可见的控制字符。只要有标识缺失，即使其他字段有差异也留待复核。去除字段首尾空白后逐字比较，保留大小写和前导零。专利局代码用两个大写字母。[美国申请号](https://www.uspto.gov/patents/apply/filing-online/info-application-number)填两位系列号、斜线和六位流水号，千位逗号可省。其他局的编号逐字比较。另行核对[公开号](https://www.uspto.gov/patents/apply/applying-online/publication-number)和[文献类型](https://www.uspto.gov/patents/search/authority-files/uspto-kind-codes)。

结果中的 `scope` 分别为 `patent_application`、`hiring_notice` 或 `supply_reference`。`stages` 按左右记录编号排列，可能与时间顺序不同。编号相同不能单独证明已经授权、录用或交货。逐项核对相应原文，编号复用需人工判断。

对原有的 `project` 记录，公告索引和配对核查都会分开采购、专利、招聘与供货。即便地区、项目和标包完全相同，跨类的配对也返回 `match: false`，在 `differences` 中标明 `activity`。这不能排除业务联系。一次核查中应统一记录格式，不同 `type` 的记录互不比较。

### 2026 年 12 月 28 日核对的九份公开文件

一人选例和判断，可以看到编号。程序判为相同的 3 对、分开的 6 对均与记录相符。去掉人工判断文件，程序的配对结果不变。样例少且经过筛选，不能估算总体准确率或证明当时就可取得。

- [申请公开文本](https://patentimages.storage.googleapis.com/f6/e3/b3/7205408054ece4/US20120111599A1.pdf#page=1)与[授权文本](https://ntrs.nasa.gov/api/citations/20180003644/downloads/20180003644.pdf#page=1)的标题有变化，首页第（21）项申请号相同。授权文本第（65）项也列出前序公开号。NASA 同一主体的[另一份授权文本](https://ntrs.nasa.gov/api/citations/20190000782/downloads/20190000782.pdf#page=1)列出的是不同公开号。
- 美国路易斯安那东区破产法院的[招聘公告](https://www.laeb.uscourts.gov/sites/laeb/files/24-03CaseAdministratorVacancyAnnouncement.pdf#page=1)和[修订稿](https://www.laeb.uscourts.gov/sites/laeb/files/24-03AmendedCaseAdministratorVacancyAnnouncement.pdf#page=1)都用 24-03，修订稿去掉了优先考虑申请的截止日期，但沿用原公告日期，无法确认修订发布日期，留空。[前一次招聘](https://www.laeb.uscourts.gov/sites/laeb/files/23-1CaseAdministratorVacancy.pdf#page=1)岗位同名，公告编号不同。
- NASA 的[发射消息](https://www.nasa.gov/blogs/commercialresupply/2024/03/21/nasas-spacex-crs-30-liftoff-at-455-p-m-edt/)和[对接消息](https://www.nasa.gov/blogs/commercialresupply/2024/03/23/dragon-spacecraft-docks-to-station-with-new-science-supplies-2/)都对应 SpaceX 第 30 次商业补给任务，后者也核对了发射时间和地点。[第 29 次任务](https://www.nasa.gov/news-release/nasa-spacex-launch-new-science-hardware-to-space-station/)另计。发射和对接均不能证明合同已验收。

[来源核查与使用范围](source-policy.zh-CN.md)

### 2026 年 12 月 27 日手工核查

布拉德福德的[中标公告](https://www.find-tender.service.gov.uk/Notice/069506-2025)列出两个标包，[签约公告](https://www.find-tender.service.gov.uk/Notice/072788-2025)分别列明合同。中标公告里的供应商汇总项不能唯一对应到某个标包。融资对照采用 [Wayve 早期轮次](https://assets.publishing.service.gov.uk/media/62ff438c8fa8f504cdec92df/cam-2025-realising-benefits-self-driving-vehicles.pdf#page=69)、[2024 年 5 月 7 日公告](https://www.gov.uk/government/news/vote-of-confidence-in-uk-economy-as-british-ai-company-wayve-secures-over-1-billion-to-develop-ai-for-self-driving-vehicles)及 [5 月 10 日](https://www.gov.uk/government/news/leading-tech-firms-invest-over-2-billion-in-the-uk-in-one-week)、[5 月 21 日](https://www.gov.uk/government/news/british-ai-pioneers-share-1-million-in-prizes-as-government-unveils-inaugural-manchester-prize-finalists)的报道。5 月 10 日只给出金额下限，重复报道不能增加独立证据数。

| 跨文档配对 | 人工无法判定 | 有标签、程序待核 | 正确合并 | 正确分开 | 已判定中的误合并 / 漏合并 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 采购（6 对） | 2 | 0 | 2 | 2 | 0 / 0 |
| 融资（6 对） | 0 | 3 | 1 | 2 | 0 / 0 |

10 对有判断依据，程序判定 7 对。5 对已知关联中找到 3 对，另有 2 对关联和 1 对无关材料待核。若把同一主体同类材料全部合并，会错合 5 对。整理者按[采购流程编号](https://standard.open-contracting.org/latest/en/schema/identifiers/)、标包说明和前后报道的引用关系判定。整理者只有一人，制定规则前已看过材料。估计总体误差还需新项目和独立标注。

### 同一采购人在不同项目中使用相同标包号

[8f60558](https://github.com/runchengxie/research-desk/commit/8f60558d5dfe14b0747d01c12eb6c263508fdf5a) 确定规则后，另选两份公告复核。坎伯兰议会的[充电设施招标公告](https://www.find-tender.service.gov.uk/Notice/077709-2025/PDF#page=1)（2025 年 11 月 27 日）和[游乐设施合同公告](https://www.find-tender.service.gov.uk/Notice/086433-2025/PDF#page=1)（2025 年 12 月 30 日）都有 1、2 号标包。招标公告是旧版，项目参考号见第 5 页。合同公告的参考号见第 1 页。按采购流程编号和采购内容核对，两者属于不同项目。

跨文档的 4 对均正确分开，包括标包号相同的 2 对。传入人工判断前后，程序的判断一致。这组材料只能检查误合并，无法衡量漏配。仍由同一人标注，结果与首组分开报告。

### 同一标包的项目参考号发生变化

英国柯克利斯议会的[招标公告](https://www.find-tender.service.gov.uk/Notice/035005-2025/PDF#page=1)（2025 年 6 月 25 日）和[框架合同公告](https://www.find-tender.service.gov.uk/Notice/073100-2025/PDF#page=1)（2025 年 11 月 12 日）都把阁楼保温列为 1 号标包，把墙体空腔保温列为 2 号标包。[后续直接授标公告](https://www.find-tender.service.gov.uk/Notice/020733-2026/PDF#page=1)（2026 年 3 月 9 日）把第 3 份合同列在 1 号标包下。项目参考号已变，公告列出的履约地区范围也更广。三份公告第 1 页的 OCID 相同。

五条记录共 8 对跨文档组合。原规则找到 4 对已知关联中的 2 对。只补入公告明载的 OCID 后，4 对关联全部找回。两次核查都正确分开了 4 对无关记录。框架合同与后续授标合同仍分开保留。整理者判定关联时也参考了 OCID，这组结果只能验证字段用法。估算准确率还需要其他采购项目和独立标注。

### 合同完成和未授标，2026 年 12 月 28 日核对

补入公告明载的采购流程编号后，7 对已知关联只找回 4 对。另 3 对涉及合同完成，原文没有标包号，不能拿合同编号代填。

- 英国农业与园艺发展委员会（AHDB）分开发了[合同 1](https://www.find-tender.service.gov.uk/Notice/033941-2025)和[合同 2](https://www.find-tender.service.gov.uk/Notice/033942-2025)。[后续公告](https://www.find-tender.service.gov.uk/Notice/005403-2026/PDF#page=1)记录两份合同均已完成。按合同编号和内容可以分别追溯，但无法判明两个条目是否对应同一标包。
- 布拉德福德教学医院的[合同](https://www.find-tender.service.gov.uk/Notice/086411-2025)比原计划更早结束。[后续公告](https://www.find-tender.service.gov.uk/Notice/002767-2026/PDF#page=1)列明原因是合同已完成。是否验收还需另查依据。
- Derby Homes [招标时](https://www.find-tender.service.gov.uk/Notice/039291-2025)把洗衣和厨房设备分成两个标包。[授标决定](https://www.find-tender.service.gov.uk/Notice/056645-2025)列明厨房设备未授标。[合同](https://www.find-tender.service.gov.uk/Notice/067347-2025)只涉及洗衣设备。洗衣设备的地区代码从 UKF 变为 UKF1，未授标项没有单列地区。

| 新版读取的输入 | 正确关联 | 正确分开 | 误合并 | 已判断但漏配 | 有标签、程序待核 | 人工无法判定 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 无 OCID | 1 | 2 | 0 | 2 | 6 | 3 |
| 公告所列 OCID | 4 | 4 | 0 | 0 | 3 | 3 |

查看这 3 个新项目之前先定了比较方法。8 份公告中有 11 条记录，跨文档组成 14 对。一名整理者按前序链接、合同编号和采购内容在评分前写下判断，整理时能看到各类编号。[旧版](https://github.com/runchengxie/research-desk/commit/56a59b25133963ed58b6536c3e7f3821c3f1abf8)无法读取缺少参考号或包含新阶段的输入。表中两次均用新版计算，只改变是否提供 OCID。去掉判断文件后，程序的配对结果不变。这组样本不能估计总体准确率，也不能证明当年已收到这些公告。

Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).
