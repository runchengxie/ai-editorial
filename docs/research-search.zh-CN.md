# 检索投研资料

[English](research-search.md) · [支持的文件格式](local-materials.zh-CN.md)

供应商已经批量出货，还是刚送样给客户验证？先搜原话，按时间码回看视频，再对照客户公告。多篇报道可能都转述了同一句话。写研究笔记时，要区分送样验证与量产。

## 本地运行

按[运行说明](editorial-setup.zh-CN.md)安装依赖，使用 Node 24。将[本地素材](local-materials.zh-CN.md)里的两份模拟 JSON 单独放在下方目录中。在仓库根目录运行以下命令。

```sh
exports_dir="$DATA_ROOT/ai-editorial/examples"
script=packages/editorial-workbench/scripts/research-search.ts
node "$script" --query 验证 -- "$exports_dir"/*.json
node "$script" --query 验证 --as-of 2026-06-06T09:06:00+08:00 -- "$exports_dir"/*.json
```

第一次检索会找到措辞相同的字幕与笔记，还会带出第 9.1 秒的画面文字。第二次只返回笔记。把截止时间提前一分钟，结果为空。只有发布时间和首次记录时间均已知，且都不晚于截止时间的资料才会入选。视频播放进度无法证明资料何时可用。可以重复传入 `--platform` 选取多个平台。

每次可读取 1 至 64 份有权使用的 UTF-8 JSON 文件，每份最多 2 MiB。任一文件格式错误都会中止整批检索。命令只读本地文件，输出含原文摘录，请妥善保管。浏览器对照面板仍然每次最多打开四份文件。

输出格式为 `research-search.v1`。系统按 SHA-256 去除完全相同的文件，再在筛选范围内标记其他文件也出现过的规范化文本（`repeated`）。来源是否独立仍需核实。`match: false` 表示同一段录制中时间重叠的上下文。判断视频是否提过某件事之前，先看取样是否达到上限（`sample_limit_reached`）。

## 工具分工

核对检索结果后，可在 `/admin/company-evidence` 打开[本地审阅文件](company-events.zh-CN.md)。资料检索按首次观察时间筛选。事件表还要等更正版本生效，且包括反证在内的全部依据均已可用。

[Bilibili Research](https://github.com/runchengxie/bilibili-research/tree/bc840d2baf2ed475d9c29a1f1505c9cb80dfa3d1) 独立维护。它可以导出字幕、语音转写与画面文字，采编台读取文件时无需登录 B 站。其他工具可按统一格式提供社媒笔记。Research Desk 负责跨来源核验，现有 AI 资讯简报保持原有选题范围。

将人工核对过的摘录录入[企业事件表](company-events.zh-CN.md)，逐字段保留依据和反证。更正时追加新版本，原件另行保存。用[本地公告索引和出处复核](disclosures.zh-CN.md)确认主体。[历史研究](https://github.com/runchengxie/quant-fundamental-research/blob/main/docs/event-study.zh-CN.md)前须核对原件回执和交易日历。检索命中不能证明资料当时已可用。
