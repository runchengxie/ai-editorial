# Compare local source material

[简体中文](local-materials.zh-CN.md) · [Local setup](editorial-setup.md)

Open an internal topic at `/admin/editorial`. Expand **Compare local sources** under Private notes. Choose up to four authorized JSON exports, each at most 2 MiB. Use localhost or HTTPS. The preview runs in the tab with the [File API](https://developer.mozilla.org/en-US/docs/Web/API/File_API/Using_files_from_web_applications) and [Zod](https://zod.dev/api).

Search for a claim. The results include excerpts that overlap the match on the same file’s timeline. Listen to the source or check the original frame. A transcript can mishear a number and OCR can lose a qualifier. A repeat flag means the same normalized text appears in another file. Check for a shared origin before counting independent sources.

Use **Add excerpt to notes** only for text you may store internally. This edits the unsaved draft. **Save topic** sends the notes, including selected text, references and file fingerprints, to the internal server. Clearing previews leaves notes untouched. Reloading loses previews. Notes do not create article evidence, change review status or enter the Markdown export. Verify claims through the existing review workflow.

## Accepted exports

Save each synthetic example as a separate UTF-8 JSON file. Search for `validation` to see repeated wording and an overlapping frame.

- [Bilibili Research media export](https://github.com/runchengxie/bilibili-research/blob/bc840d2baf2ed475d9c29a1f1505c9cb80dfa3d1/src/skills/bilibili-research/scripts/media.ts) (`evidence.json`). The source can be `subtitle`, `asr` or `frames`. Time offsets are milliseconds from the start of that file. Speech timestamps can be approximate. A frame needs OCR text to appear. A sampling limit triggers a partial-coverage notice. A BV identifier and part are retained when available.

```json
{"source":"subtitle","segments":[{"start_ms":8000,"end_ms":12500,"text":"Customer validation is pending."}],"frames":[{"at_ms":9100,"ocr":[{"text":"Prototype 2"}]}]}
```

- Normalized video excerpts or one untimed note. Use a platform ID, public URL or short source label, and two ISO timestamps with offsets. First observation must be at or after publication. Set both offsets to null for a note. Do not supply signed URLs. URL queries and fragments are omitted. The preview does not visit the source.

```json
{"platform":"other","source":"https://example.org/demo","published":"2026-06-06T09:00:00+08:00","first_seen":"2026-06-06T09:06:00+08:00","segments":[{"start_ms":null,"end_ms":null,"text":"Customer validation is pending."}]}
```

Each file must have 1–5,000 readable excerpts. Timed segments use ordered nonnegative integer offsets and an end at or after the start. Invalid batches leave prior previews and drafts intact. The SHA-256 identifier refers to the selected JSON bytes. It says nothing about who produced the original material. Do not compare playback offsets across different recordings as wall-clock times. No platform login, collection, transcription, model call or publication is started by this panel.
