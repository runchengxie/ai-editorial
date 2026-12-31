# 本地复查企业事件

[English](company-events.md) · [本地检索](research-search.zh-CN.md) · [开发计划](todo.zh-CN.md)

按[运行说明](editorial-setup.zh-CN.md)安装依赖，使用 Node 24.22.2 或更高版本。命令只读本地资料，不联网采集、调用模型或发布。请在仓库外使用专用 SQLite 文件，妥善保管摘录、查询和结果。

新建目录 `$DATA_ROOT/research-desk/evaluations/e1-example`，将下面的模拟批次保存为其中的 `batch.json`。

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

在仓库根目录运行。第一次导入新增一条，第二次报告一条重复。截止时间比版本生效早一秒，返回零条。后两次查询各返回一条。

```sh
dir="$DATA_ROOT/research-desk/evaluations/e1-example"
script=packages/editorial-workbench/scripts/company-events.ts
node "$script" --store "$dir/events.sqlite" --import "$dir/batch.json"
node "$script" --store "$dir/events.sqlite" --import "$dir/batch.json"
node "$script" --store "$dir/events.sqlite" --as-of 2026-02-02T09:59:59Z
node "$script" --store "$dir/events.sqlite" --issuer ACME --kind sample_shipping --query samples
node "$script" --store "$dir/events.sqlite" --id demo-01 --history
```

## 在采编台审阅证据

用管理员身份从[内部采编台](editorial-setup.zh-CN.md)打开 `/admin/company-evidence`。使用本机地址或可信的 HTTPS 站点。选择“查看示例”可以复查一笔模拟交付。截至 `2026-02-03`，供应商称已经交付量产系统。到 `2026-02-04T14:00:00Z`，客户记录表明收到的是样品。选择“事件类型”可对照双方说法，切换到上一版可查看当时的依据。

请确认整个专用事件库都允许本地审阅。导出文件包含所有版本、摘录和内部备注。请保存在 Git 仓库、发布目录和研究输入目录之外。

```sh
(umask 077 && set -C && node "$script" --store "$dir/events.sqlite" --export-review > "$dir/review.json")
```

选择“打开审阅文件”。浏览器会先校验格式、版本顺序和历史摘要。每份 `company-events.review.v1` 文件最多包含 2,000 个版本，大小不超过 8 MiB。超过限制的事件库仍可用命令行查询。页面不会把记录、文件名或查询内容发给服务器，也不会将证据写入浏览器存储。清空审阅或关闭页面后，磁盘上的文件仍然保留。

截止时间留空时可查看时间不全的记录。单填日期按 UTC 零点计算，指定时刻需带 `Z` 或时区偏移，包含截止时刻。检索和筛选以每条主张在当时可见的最后一个版本为准。历史版本、上版内容和计数也受截止时间约束。缺时间的版本不参与重放，使用日末估计值的版本会单独标明。

将历史摘要 `history_sha256` 与同一状态下导出的研究文件中的 `manifest.sha256` 对照。两者一致只能确认版本相同。原件真实性、实际收取时间和入样资格仍需另行核验。更正时用命令行追加版本，再导出新文件打开。

## 导出完整研究历史

请使用专用库，先确认**库内所有版本**都获准用于这项研究。`--history` 只用于本地查询。按关键词或主体筛选可能漏掉最后一次更正，即使留下的版本号连续也看不出来。将完整历史写入新的私有文件，再由 [event-study](https://github.com/runchengxie/quant-fundamental-research/blob/main/docs/event-study.zh-CN.md) 设置研究截止时间。

```sh
(umask 077 && set -C && node "$script" --store "$dir/events.sqlite" --export-history > "$dir/history.json")
```

示例会导出 `demo-01` 的一个版本。命令仅接受 `--store` 和 `--export-history`，从同一份 SQLite 快照读取全部版本，保留缺时间的记录。`company-events.history.v1` 固定使用 `scope=all_versions` 和 `as_of=null`。

- `results` 按编号的 ASCII 顺序和版本号数值升序排列。每行含主体编号、版本摘要、生效及可用时间、争议字段，以及逐条依据的时间、精度和可选原件摘要。原文、网址、笔记和主张正文留在工作台。编号和摘要仍可能关联到私有资料。
- `manifest.row_count` 统计版本行数。`manifest.heads` 按相同的编号顺序列出 `[编号, 末版号]`。`manifest.sha256` 对结果数组的紧凑 UTF-8 JSON 计算摘要，各层对象的键升序排列，数组顺序保持不变。每行的 `sha256` 单独标识库中的完整版本。

冻结研究样本时另存清单。摘要能发现意外改动，无法证明导出者身份、发现从未入库的材料或确认授权。工作台的截止时间包含该时刻。研究端要求开盘晚于资料可用时间，且早于研究截止时间。

## 核对和更正

- 每次导入一份 UTF-8 JSON 文件（最多 2 MiB，含 1 至 1,000 条完整版本）。人工为每条主张指定稳定编号。投产表态、送样、量产系统交付分别编号。编号、主体代码和类型以 ASCII 字母或数字开头，允许字母、数字和 `._:-`，最多 128 字符。E1 暂不按名称匹配公司或统计独立来源。
- 更正时复制整条记录，沿用编号，`version` 从 1 起逐次加一，在 `note` 写明原因。按已有记录填写该版的生效时间 `effective`，不能把今天修改的文本倒填到过去。已知生效时间不得倒退，已知可用时间必须递增。证据排序、字段列表排序和重复的相同证据不影响去重。同编号同版本内容不同、跳号或证据无效都会回滚整批导入。
- 示例列出的四个字段和非空的 `unit`、`event` 均须有支持依据。遇到反证，在新版保留支持证据，追加 `stance: "refute"` 的证据并列出涉及的字段。对照 `disputed_fields` 逐条核实双方摘录。引用次数不能证明事实成立。
- 填写稳定来源标签或公开网址、具体位置、留存摘录和逐字引文。手工摘要标为 `summary`，直接引文标为 `original`。另行保存每版完整原件。可用 `source_sha256` 提供原件摘要（64 位小写十六进制）。工具计算摘录和规范化版本的 SHA-256，只检查引文是否出现在摘录中。原件和字段解释仍需人工核对。
- 事件区间含首尾日期，例如 `{"start":"2026-01-01","end":"2026-03-31","precision":"quarter"}`，精度可选 day、month、quarter、year、range。边界不明时填 `event: null`。披露日不能代替交付日。
- 时间用 UTC 或带偏移的 ISO 时间戳，最多精确到毫秒。发布精度可选 `timestamp`、`sec_acceptance`、`date_end_proxy`（显式填入的日末估计值），发布时间为空时用 `unknown`。日末估计值不能用于交易时点。版本生效、全部证据的发布和首次记录时间取最晚值，任一为空则整版不进入历史回放。事件日期未知时，仍可复查有完整可用时间的表态。
- 查询只读。不设截止时间时可以查看缺时间的最新版。设置截止时间后，先按编号选出截至当时可用的最新版，再筛选。加 `--history` 查看所有符合条件的版本。可精确筛选编号、主体和类型，或对主体、产品、类型、单位、说法、备注和摘录做规范化子串检索。结果格式为 `company-events.result.v1`。当前工具在内存中扫描版本，适合小规模本地复核。
