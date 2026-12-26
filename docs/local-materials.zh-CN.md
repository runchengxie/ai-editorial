# 对照本地素材

[English](local-materials.md) · [本地运行](editorial-setup.zh-CN.md)

在内部工作台 `/admin/editorial` 打开一个选题，展开内部备注下方的「对照本地素材」。一次最多对照四份有权使用的 JSON 文件，每份不超过 2 MiB。请使用 localhost 或 HTTPS。当前标签页使用 [File API](https://developer.mozilla.org/en-US/docs/Web/API/File_API/Using_files_from_web_applications) 和 [Zod](https://zod.dev/api) 读取并校验内容。

搜索待核实的说法时，预览会保留同一文件中与命中片段时间重叠的内容。回听原声、核对原画面，可以发现转写中的数字错误或画面文字识别遗漏的限定条件。重复提示只表示其他文件也有相同的规范化文本。判断是否有多份独立证据前，先查明转述来源。

点击「加入备注」会将所选内容追加到未保存的草稿中。请只选择允许内部留存的内容。点击「保存选题」才会把备注中的摘录、来源和文件指纹提交给内部服务器。清空预览不会删除备注，刷新页面会丢失预览。备注不会生成文章证据、改变审核状态或进入 Markdown 导出。正式核实仍走原有审核流程。

## 文件格式

把下面两段虚构的示例分别保存为 UTF-8 JSON 文件。搜索 `验证` 即可看到重复转述和同一时段的画面文字。

- [Bilibili Research 的媒体导出](https://github.com/runchengxie/bilibili-research/blob/bc840d2baf2ed475d9c29a1f1505c9cb80dfa3d1/src/skills/bilibili-research/scripts/media.ts)文件 `evidence.json` 支持 `subtitle`、`asr` 和 `frames`。时间码从该文件起点计算，单位为毫秒。语音转写的时间可能是近似值。只有识别出文字的画面才会显示。取样达到上限时会提示覆盖不全。有 BV 号和分集号时一并保留。

```json
{"source":"subtitle","segments":[{"start_ms":8000,"end_ms":12500,"text":"客户验证尚未完成。"}],"frames":[{"at_ms":9100,"ocr":[{"text":"第二版样机"}]}]}
```

- 其他平台整理出的带时间码片段或单条笔记，需附平台标识、公开网址或简短来源名称。发布时间和首次观察时间使用带时区偏移的 ISO 时间，后者不能早于前者。没有时间码的笔记把两个偏移量设为 null。请勿使用带签名的网址。预览会省略网址中的查询参数和片段，且不会访问网址。

```json
{"platform":"other","source":"https://example.org/demo","published":"2026-06-06T09:00:00+08:00","first_seen":"2026-06-06T09:06:00+08:00","segments":[{"start_ms":null,"end_ms":null,"text":"客户验证尚未完成。"}]}
```

每份文件应包含 1 至 5,000 条可读摘录。时间码须为非负整数，按起点排序，终点不得早于起点。如果本批文件有误，原预览和草稿保持不变。SHA-256 指纹对应选中的 JSON 文件，不能证明原始内容的作者身份。不同录制文件中的相同时间码可能对应完全不同的现实时间。本功能不启动平台登录、抓取、转写、模型调用或发布。
