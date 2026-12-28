import { useEffect, useMemo, useRef, useState } from "react";
import { data } from "react-router";
import { adminPageGet, GRAY_HEADERS } from "../../../apps/web/app/lib/admin.server.ts";
import { maxReviewBytes, stamp } from "../shared/claims.ts";
import type { MessageKey } from "../shared/locales/en.ts";
import { Language, Link, Field, useLocale, input, button, panel } from "./shared.tsx";
import { message, type Locale } from "./locale.ts";
import { parseReview, visibleClaims } from "./review-data.ts";
import { exampleReview } from "./review-example.ts";
import { ClaimDetail, kindName } from "./review-detail.tsx";

export async function loader({ request }: { request: Request }) {
  await adminPageGet(request, "/api/admin/me");
  return data(null, { headers: GRAY_HEADERS });
}
export const headers = () => GRAY_HEADERS;

type Snapshot = Awaited<ReturnType<typeof parseReview>>;
const command =
  '(umask 077 && set -C && node packages/editorial-workbench/scripts/company-events.ts --store "$STORE" --export-review > "$REVIEW")';
const primary =
  "rounded-control bg-accent px-4 py-2.5 text-sm font-medium text-accent-contrast disabled:opacity-50 hover:opacity-90";

export default function Review() {
  const { locale, choose, t } = useLocale();
  const file = useRef<HTMLInputElement>(null);
  const request = useRef(0);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [example, setExample] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  function clear() {
    request.current++;
    setSnapshot(null);
    setBusy(false);
    setExample(false);
    setError(null);
  }
  useEffect(() => {
    window.addEventListener("pagehide", clear);
    return () => {
      request.current++;
      window.removeEventListener("pagehide", clear);
    };
  }, []);

  async function open(selected?: File) {
    clear();
    const token = request.current;
    if (selected && selected.size > maxReviewBytes) return setError("reviewLimit");
    if (!globalThis.crypto?.subtle) return setError("materialSecure");
    setBusy(true);
    try {
      const raw = selected
        ? JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await selected.arrayBuffer()))
        : exampleReview;
      const checked = await parseReview(raw);
      if (request.current !== token) return;
      setSnapshot(checked);
      setExample(!selected);
    } catch {
      if (request.current === token) setError("reviewInvalid");
    } finally {
      if (request.current === token) setBusy(false);
    }
  }

  const picker = (
    <button className={primary} disabled={busy} onClick={() => file.current?.click()}>
      {t(snapshot ? "reviewReplace" : "reviewChoose")}
    </button>
  );
  return (
    <div lang={locale} className="min-w-0 space-y-5 text-ink" translate="no">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/admin/editorial" className="text-sm text-accent-ink hover:underline">
          ← {t("boardTitle")}
        </Link>
        <Language {...{ locale, choose, t }} />
      </header>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-medium text-accent-ink">{t("reviewPrivate")}</p>
          <h1 className="text-2xl font-semibold tracking-tight">{t("evidenceTitle")}</h1>
        </div>
        {snapshot && (
          <div className="flex flex-wrap gap-2">
            {picker}
            <button className={button} onClick={clear}>
              {t("reviewClear")}
            </button>
          </div>
        )}
      </div>
      <input
        hidden
        type="file"
        aria-label={t("reviewChoose")}
        accept=".json,application/json"
        ref={file}
        onChange={(event) => {
          const selected = event.target.files?.[0];
          event.target.value = "";
          if (selected) void open(selected);
        }}
      />
      {error && (
        <p role="alert" className="rounded-control bg-hot-soft p-3 text-sm text-hot">
          {t(error)}
        </p>
      )}
      {snapshot ? (
        <>
          {example && (
            <p
              role="status"
              className="rounded-control bg-accent-soft px-3 py-2 text-sm font-medium text-accent-ink"
            >
              {t("reviewExample")}
            </p>
          )}
          <BrowserReview key={snapshot.history_sha256} snapshot={snapshot} locale={locale} />
          <details className="text-sm text-ink-3">
            <summary className="cursor-pointer">{t("reviewFingerprint")}</summary>
            <code className="mt-2 block break-all select-all">
              SHA-256 {snapshot.history_sha256}
            </code>
          </details>
        </>
      ) : (
        <section className={panel + " space-y-5"}>
          <div className="max-w-xl space-y-2">
            <h2 className="text-lg font-medium">{t("reviewIntro")}</h2>
            <p className="text-sm leading-relaxed text-ink-2">{t("reviewHelp")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {picker}
            <button className={button} disabled={busy} onClick={() => void open()}>
              {t("reviewOpen")}
            </button>
            {busy && <span role="status">{t("materialReading")}</span>}
          </div>
          <details className="border-t border-line pt-4 text-sm">
            <summary className="cursor-pointer font-medium text-ink-2">{t("reviewHow")}</summary>
            <p className="my-3">{t("reviewHowHint")}</p>
            <code className="block rounded-control bg-bg-sunk p-3 break-all select-all">
              {command}
            </code>
          </details>
        </section>
      )}
      <p className="text-sm text-ink-3">{t("reviewPrivacy")}</p>
    </div>
  );
}

const groupLabels = ["reviewAll", "reviewIssues", "reviewRevised", "reviewUndated"] as const;
function BrowserReview({ snapshot, locale }: { snapshot: Snapshot; locale: Locale }) {
  const t = (key: MessageKey) => message(locale, key);
  const [query, setQuery] = useState("");
  const [when, setWhen] = useState("");
  const [issuer, setIssuer] = useState("");
  const [kind, setKind] = useState("");
  const [group, setGroup] = useState<(typeof groupLabels)[number]>("reviewAll");
  const [selected, setSelected] = useState("");
  const [limit, setLimit] = useState(12);
  const cutoff = when.trim();
  const asOf = /^\d{4}-\d\d-\d\d$/.test(cutoff) ? cutoff + "T00:00:00Z" : cutoff;
  const invalid = !!asOf && !stamp.safeParse(asOf).success;
  const heads = useMemo(
    () => (invalid ? [] : visibleClaims(snapshot.versions, { asOf: asOf || undefined })),
    [snapshot, asOf, invalid],
  );
  const options = (which: "issuer" | "kind") =>
    [...new Set(heads.map((c) => c.current[which]))].sort();
  const issuers = options("issuer");
  const kinds = options("kind");
  const results = useMemo(
    () =>
      invalid
        ? []
        : visibleClaims(snapshot.versions, {
            asOf: asOf || undefined,
            issuer,
            kind,
            query,
          }).sort((a, b) => (b.current.available ?? "").localeCompare(a.current.available ?? "")),
    [snapshot, invalid, asOf, issuer, kind, query],
  );
  const groups = {
    reviewAll: results,
    reviewIssues: results.filter((c) => c.current.disputed_fields.length),
    reviewRevised: results.filter((c) => c.versions.length > 1),
    reviewUndated: results.filter((c) => !c.current.available),
  };
  const displayed = groups[group].slice(0, limit);
  const claim = displayed.find((c) => c.current.id === selected) ?? displayed[0];
  const count = (n: number) => n.toLocaleString(locale);
  function resetSelection() {
    setLimit(12);
    setSelected("");
  }
  function reset() {
    resetSelection();
    setIssuer("");
    setKind("");
    setQuery("");
    setGroup("reviewAll");
    setWhen("");
  }
  return (
    <>
      <section className="space-y-3">
        <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1.5fr_2fr]">
          <Field label={t("reviewFind")}>
            <input
              type="search"
              className={input}
              placeholder={t("reviewFindHint")}
              value={query}
              maxLength={500}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => {
                resetSelection();
                setQuery(e.target.value);
              }}
            />
          </Field>
          <Field label={t("issuer")}>
            <select
              className={input}
              value={issuer}
              onChange={(e) => {
                resetSelection();
                setIssuer(e.target.value);
              }}
            >
              <option value="">{t("all")}</option>
              {issuer && !issuers.includes(issuer) && (
                <option value={issuer} disabled>
                  {t("reviewUnavailable")}
                </option>
              )}
              {issuers.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </Field>
          <Field label={t("reviewType")}>
            <select
              className={input}
              value={kind}
              onChange={(e) => {
                resetSelection();
                setKind(e.target.value);
              }}
            >
              <option value="">{t("all")}</option>
              {kind && !kinds.includes(kind) && (
                <option value={kind} disabled>
                  {t("reviewUnavailable")}
                </option>
              )}
              {kinds.map((v) => (
                <option key={v} value={v}>
                  {kindName(v, locale)}
                </option>
              ))}
            </select>
          </Field>
          <div>
            <Field label={t("reviewAsOf")}>
              <input
                className={input}
                value={when}
                autoComplete="off"
                maxLength={40}
                placeholder={t("reviewHead")}
                aria-describedby="review-time"
                aria-invalid={invalid}
                onChange={(e) => {
                  setLimit(12);
                  setWhen(e.target.value);
                }}
              />
            </Field>
            <p
              id="review-time"
              className={"mt-1.5 text-xs " + (invalid ? "text-hot" : "text-ink-3")}
            >
              {invalid
                ? t("reviewTimeInvalid")
                : asOf
                  ? new Date(asOf).toISOString()
                  : t("reviewTimeHint")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {groupLabels.map((label) => (
            <button
              key={label}
              aria-pressed={group === label}
              onClick={() => {
                resetSelection();
                setGroup(label);
              }}
              className={
                "rounded-full px-3 py-2 text-sm " +
                (group === label ? "bg-ink text-bg" : "bg-bg-sunk text-ink-2 hover:bg-accent-soft")
              }
            >
              {t(label)} <span className="ml-1 tabular-nums">{count(groups[label].length)}</span>
            </button>
          ))}
          <button className="ml-auto py-2 text-sm text-accent-ink hover:underline" onClick={reset}>
            {t("reviewReset")}
          </button>
        </div>
      </section>
      {!invalid &&
        (claim ? (
          <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <section
              aria-label={t("reviewAll")}
              className="max-h-56 overflow-auto rounded-card border border-line bg-surface [overflow-wrap:anywhere] md:sticky md:top-4 md:max-h-[78vh]"
            >
              {displayed.map(({ current: row }) => (
                <button
                  key={row.id}
                  aria-pressed={row.id === claim.current.id}
                  onClick={() => setSelected(row.id)}
                  className={
                    "block w-full border-b border-line p-4 text-left break-words last:border-b-0 " +
                    (row.id === claim.current.id
                      ? "bg-accent-soft shadow-[inset_3px_0_var(--accent)]"
                      : "hover:bg-bg-sunk")
                  }
                >
                  <span className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-3">
                    <span className="font-medium text-ink">{row.issuer}</span>
                    <span>
                      {t("version")} {row.version}
                    </span>
                  </span>
                  <span className="mt-1 block text-sm font-medium text-accent-ink">
                    {kindName(row.kind, locale)} · {row.product}
                  </span>
                  <span className="mt-1 line-clamp-2 text-sm leading-relaxed">{row.assertion}</span>
                  <span className="mt-2 flex flex-wrap gap-2 text-xs text-ink-3">
                    <span>{row.id}</span>
                    {!!row.disputed_fields.length && (
                      <span className="text-hot">{t("reviewIssues")}</span>
                    )}
                    {!row.available && <span>{t("reviewUndated")}</span>}
                  </span>
                </button>
              ))}
              {groups[group].length > limit && (
                <button
                  className="w-full p-3 text-sm text-accent-ink hover:underline"
                  onClick={() => setLimit(limit + 12)}
                >
                  {t("reviewMore")}
                </button>
              )}
            </section>
            <ClaimDetail key={claim.current.sha256 + ":" + asOf} claim={claim} locale={locale} />
          </div>
        ) : (
          <p className={panel} role="status">
            {t("reviewNone")}
          </p>
        ))}
    </>
  );
}
