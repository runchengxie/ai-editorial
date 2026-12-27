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
dir="$DATA_ROOT/ai-editorial/evaluations/e1-example"
node "$script" --catalog "$dir/catalog.json" --market SSE --code 600001 --from 2026-02-01 --to 2026-02-02
node "$script" --catalog "$dir/catalog.json" --store "$dir/events.sqlite" --issuer ACME --social "$dir/posts.json" --as-of 2026-02-03T00:00:00Z
node "$script" --store "$dir/events.sqlite" --review "$dir/review.json"
```

- 市场选 SSE、SZSE、BSE 或 SEC。公告使用唯一编号，美股使用带连字符的申报编号。保留附件编号及已存正文的 SHA-256。缺正文单列。补充公告用新编号，amends 指向原件。可按 --issuer、--name、--parent 查询。主体区间含首尾两天，改名、换代码和母公司变更分别拆段。身份有歧义时保留未确认状态。保存旧索引，按实际时间填写映射和公告的观察时间。缺发布日期的公告不参加截止时间查询。
- 按主体、地区、项目和标包分组。阶段支持 tender、candidate、award、contract、acceptance、termination、patent_application、patent_grant、hiring 和 supply。缺标包时单列未知。融资用 `{"type":"funding","deal":"D1","currency":"USD","amount":"100","round":"A"}`，缺项填 null。逐项对照关联的 E1 依据核实冲突。分组编号由人工指定。合成测试将六个阶段归在一起，另一个标包分开，未知一条，两份融资报道归为一轮。无法由此估计真实误判率。
- 传入 [S1](https://github.com/runchengxie/social-media-research) 导出或 `{"schema":"social-snapshots.v1","records":[],"outages":[]}`。与 E1 来源网址精确匹配，已知转载填写 origin。来源数以 E1 引用为起点，缺少社媒原帖仍按原始出处去重。循环转载无法确认出处，删除的帖子不计入讨论。独立性仍需人工核对。十次转载增加十次讨论，原始出处数不变。争议状态只随 E1 版本改变。待核实项列出日期、正文、摘要和反证问题。
- 本地审核文件示例为 `{"schema":"event-review.v1","approved":true,"as_of":"2026-02-03T00:00:00.000Z","items":[{"id":"demo-01","sha256":"REPLACE","source":"https://example.org/notice","en":"Trial","zh-CN":"试用"}]}`。换成真实 UTC 审核时间、最新主张摘要和原始依据中的 HTTPS 网址，不带查询或片段。E1 示例仅有标签，需追加含网址的版本。审核者须检查公开措辞和使用权。文件记录人工批准，不提供身份认证，24 小时后失效。Pages 投影仅含双语文案、来源、可用时间和争议标记。命令不发布内容。

离线评估匹配时，第一条命令可加 `--pairs labels.json`，传入人工判定，例如 `[{"left":"notice-1","right":"notice-2","same":false}]`。audit 分别统计误合并、漏合并和无法确认的配对。不得将评估标签用于历史特征。
