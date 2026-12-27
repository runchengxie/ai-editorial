import { BEIJING_TIMEZONE } from "@aihot/contracts/time";
import { useMemo, useState } from "react";
import { message, type Locale } from "./locale.ts";
import type { MessageKey } from "../shared/locales/en.ts";
import { Field, input, button } from "./shared.tsx";
import {
  appendNote,
  maxBytes,
  maxFiles,
  normalize,
  parseMaterial,
  repeated,
  search,
  sourceNote,
  timeline,
  type Material,
} from "../shared/materials.ts";

const pageSize = 12;
const kindLabels = {
  subtitle: "materialSubtitle",
  asr: "materialSpeech",
  ocr: "materialFrame",
  excerpt: "materialTranscript",
  note: "materialNote",
} as const;

async function read(file: File) {
  const bytes = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const id = Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  return parseMaterial(
    JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
    id,
  );
}

export function MaterialPreview({
  locale,
  notes,
  change,
}: {
  locale: Locale;
  notes: string;
  change: (next: string) => void;
}) {
  const t = (key: MessageKey) => message(locale, key);
  const [items, setItems] = useState<Material[]>([]);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState<MessageKey | null>(null);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const wallClock = new Intl.DateTimeFormat(locale, {
    timeZone: BEIJING_TIMEZONE,
    dateStyle: "medium",
    timeStyle: "long",
  });
  const matches = useMemo(
    () => items.map((d) => search(d.clips, query)),
    [items, query],
  );
  const repeats = useMemo(() => repeated(items), [items]);

  async function add(files: File[]) {
    if (!files.length || busy) return;
    setIssue(null);
    setNotice(null);
    if (
      files.length + items.length > maxFiles ||
      files.some((f) => f.size > maxBytes)
    ) {
      setIssue("materialSize");
      return;
    }
    if (!globalThis.crypto?.subtle) {
      setIssue("materialSecure");
      return;
    }
    setBusy(true);
    try {
      const next = [...items, ...(await Promise.all(files.map(read)))];
      if (new Set(next.map((d) => d.id)).size !== next.length) {
        setIssue("materialDuplicate");
        return;
      }
      setItems(next);
      setLimit(pageSize);
    } catch {
      setIssue("materialInvalid");
    } finally {
      setBusy(false);
    }
  }

  function append(line: string) {
    setNotice(null);
    const next = appendNote(notes, line);
    if (next === null) {
      setIssue(notes.includes(line) ? "materialAlready" : "materialLong");
      return;
    }
    setIssue(null);
    change(next);
    setNotice("materialAdded");
  }

  return (
    <details className="rounded-control border border-line p-4 text-sm">
      <summary className="cursor-pointer font-medium text-ink">
        {t("materialTitle")}
      </summary>
      <div className="mt-3 space-y-3">
        <p className="text-ink-2">{t("materialHelp")}</p>
        <Field label={t("materialFile")}>
          <input
            type="file"
            accept=".json,application/json"
            multiple
            className={input}
            disabled={busy}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              void add(files);
            }}
          />
        </Field>
        {items.length > 0 && (
          <>
            <Field label={t("materialSearch")}>
              <input
                type="search"
                className={input}
                maxLength={200}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLimit(pageSize);
                }}
              />
            </Field>
            <button
              type="button"
              className={button}
              disabled={busy}
              onClick={() => {
                setItems([]);
                setQuery("");
                setNotice(null);
                setIssue(null);
              }}
            >
              {t("materialClear")}
            </button>
          </>
        )}
        {issue && (
          <p role="alert" className="text-ink">
            {t(issue)}
          </p>
        )}
        {(busy || notice) && (
          <p role="status" className="text-accent">
            {busy ? t("materialReading") : notice && t(notice)}
          </p>
        )}
        <div className="grid gap-4 lg:grid-cols-2">
          {items.map((d, i) => (
            <section
              key={d.id}
              className="min-w-0 border-t border-line pt-3 [overflow-wrap:anywhere]"
            >
              <h3 className="font-medium text-ink">
                {d.source || t("materialLocal")} · {d.id.slice(0, 12)}
              </h3>
              {d.published && d.seen && (
                <p className="text-xs text-ink-2">
                  {t("materialPublished")}{" "}
                  <time dateTime={d.published}>
                    {wallClock.format(new Date(d.published))}
                  </time>
                  <br />
                  {t("materialSeen")}{" "}
                  <time dateTime={d.seen}>
                    {wallClock.format(new Date(d.seen))}
                  </time>
                </p>
              )}
              {d.truncated && (
                <p className="text-ink-2">{t("materialIncomplete")}</p>
              )}
              {matches[i].length === 0 && <p>{t("materialEmpty")}</p>}
              <ol className="mt-2 space-y-3">
                {matches[i].slice(0, limit).map((c, j) => (
                  <li key={j}>
                    <p className="text-xs tabular-nums text-ink-2">
                      {t(kindLabels[c.kind])} {timeline(c)}
                      {repeats.has(normalize(c.text)) && (
                        <strong className="ml-2 text-accent">
                          {t("materialRepeat")}
                        </strong>
                      )}
                    </p>
                    <p className="my-1 whitespace-pre-wrap text-ink">
                      {c.text}
                    </p>
                    <button
                      type="button"
                      className="text-accent underline"
                      onClick={() => append(sourceNote(d, c))}
                    >
                      {t("materialAppend")}
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
        {matches.some((m) => m.length > limit) && (
          <button
            type="button"
            className={button}
            onClick={() => setLimit((n) => n + pageSize)}
          >
            {t("materialMore")}
          </button>
        )}
      </div>
    </details>
  );
}
