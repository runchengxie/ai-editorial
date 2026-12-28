import { useRef, useState } from "react";
import { field, type ClaimField } from "../shared/claims.ts";
import type { MessageKey } from "../shared/locales/en.ts";
import { input, Field } from "./shared.tsx";
import { message, type Locale } from "./locale.ts";
import type { Claim, Version } from "./review-data.ts";

const kinds = [
  "production_statement",
  "sample_shipping",
  "production_system_shipping",
  "vendor_shipping",
  "inventory_balance",
  "orders_backlog",
  "orders_omitted",
] as const;
export function kindName(value: string, locale: Locale) {
  const key = kinds.find((k) => k === value);
  return key ? message(locale, key) : value;
}

type Proof = Version["evidence"][number];
const fieldName = (key: ClaimField) => (key === "kind" ? "reviewType" : key);
function period(row: Version, locale: Locale) {
  if (!row.event) return message(locale, "reviewMissingValue");
  const { start, end, precision } = row.event;
  const day = new Intl.DateTimeFormat(locale, { timeZone: "UTC", dateStyle: "medium" });
  const date = (value: string) => day.format(new Date(value + "T00:00:00Z"));
  return (
    (start === end ? date(start) : date(start) + " – " + date(end)) +
    " · " +
    message(locale, precision)
  );
}

function time(iso: string | null, locale: Locale) {
  if (!iso) return message(locale, "reviewMissingValue");
  const date = new Date(iso);
  const format = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    ...(date.getUTCMilliseconds() ? { fractionalSecondDigits: 3 as const } : {}),
    timeZone: "UTC",
  });
  return (
    <time dateTime={iso} title={iso}>
      {format.format(date)} UTC
    </time>
  );
}

function Source({ proof, locale }: { proof: Proof; locale: Locale }) {
  const t = (key: MessageKey) => message(locale, key);
  const index = proof.excerpt.indexOf(proof.quote);
  const refute = proof.stance === "refute";
  return (
    <section className="space-y-3 border-t border-line p-4 text-sm sm:px-6">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <strong
          className={
            "rounded-control px-2 py-1 font-medium " +
            (refute ? "bg-hot-soft text-hot" : "bg-accent-soft text-accent-ink")
          }
        >
          {t(proof.stance)}
        </strong>
        <span className="font-medium">
          {t(proof.medium === "original" ? "original" : "reviewSummary")}
        </span>
        <span className="text-ink-3">{proof.fields.map((f) => t(fieldName(f))).join(" · ")}</span>
      </div>
      <blockquote
        className={
          "border-l-2 pl-3 leading-7 whitespace-pre-wrap text-ink-2 " +
          (refute ? "border-hot" : "border-accent")
        }
      >
        {proof.excerpt.slice(0, index)}
        <mark className={"font-medium text-ink " + (refute ? "bg-hot-soft" : "bg-accent-soft")}>
          {proof.quote}
        </mark>
        {proof.excerpt.slice(index + proof.quote.length)}
      </blockquote>
      <div className="leading-relaxed">
        <div className="font-medium">
          <bdi>{proof.source}</bdi>
        </div>
        <div className="text-ink-3">{proof.location}</div>
      </div>
      <dl className="grid gap-2 text-xs text-ink-2 sm:grid-cols-2">
        <div>
          <dt className="mb-1 text-ink-3">
            {t("materialPublished")} · {t(proof.publication_precision)}
          </dt>
          <dd>{time(proof.published, locale)}</dd>
        </div>
        <div>
          <dt className="mb-1 text-ink-3">{t("materialSeen")}</dt>
          <dd>{time(proof.first_seen, locale)}</dd>
        </div>
      </dl>
      {proof.source_sha256 && (
        <details className="text-xs text-ink-3">
          <summary className="cursor-pointer">{t("reviewSourceHash")}</summary>
          <code className="block select-all">{proof.source_sha256}</code>
        </details>
      )}
    </section>
  );
}

export function ClaimDetail({ claim, locale }: { claim: Claim; locale: Locale }) {
  const excerpts = useRef<HTMLHeadingElement>(null);
  const [index, setIndex] = useState(claim.versions.length - 1);
  const [filter, setFilter] = useState<ClaimField | null>(null);
  const row = claim.versions[index]!;
  const prior = claim.versions[index - 1];
  const t = (key: MessageKey) => message(locale, key);
  const value = (v: Version, f: ClaimField) =>
    f === "event"
      ? period(v, locale)
      : f === "kind"
        ? kindName(v.kind, locale)
        : (v[f] ?? t("reviewMissingValue"));
  const proofs = row.evidence
    .filter((e) => !filter || e.fields.includes(filter))
    .sort((a, b) => Number(b.stance === "refute") - Number(a.stance === "refute"));
  const proxy = row.evidence.some((e) => e.publication_precision === "date_end_proxy");
  return (
    <article className="min-w-0 rounded-card border border-line bg-surface [overflow-wrap:anywhere]">
      <div className="space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-ink-3">
            {t("reviewClaimId")} <code className="select-all text-ink">{row.id}</code>
          </div>
          <Field label={t("reviewChanges")}>
            <select
              className={input}
              value={index}
              onChange={(e) => {
                setIndex(Number(e.target.value));
                setFilter(null);
              }}
            >
              {claim.versions
                .map((item, i) => (
                  <option key={item.sha256} value={i}>
                    {t("version")} {item.version}
                  </option>
                ))
                .reverse()}
            </select>
          </Field>
        </div>
        {row !== claim.current && (
          <p className="text-sm font-medium text-hot">{t("reviewHistorical")}</p>
        )}
        <h2 className="text-xl leading-snug font-semibold">{row.assertion}</h2>
        <button
          className="text-sm font-medium text-accent-ink hover:underline"
          onClick={() => {
            excerpts.current?.focus({ preventScroll: true });
            excerpts.current?.scrollIntoView({ block: "start" });
          }}
        >
          {t("reviewProof")} · {proofs.length.toLocaleString(locale)} ↓
        </button>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-ink-3">{t("reviewEffective")}</dt>
            <dd>{time(row.effective, locale)}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-3">{t("reviewAvailable")}</dt>
            <dd>{time(row.available, locale)}</dd>
          </div>
        </dl>
        {(!row.available || proxy) && (
          <p className="rounded-control bg-hot-soft px-3 py-2 text-sm text-hot">
            {t(!row.available ? "reviewMissing" : "reviewProxy")}
          </p>
        )}
        <p className="rounded-control bg-bg-sunk px-3 py-2 text-sm leading-relaxed text-ink-2 whitespace-pre-wrap">
          <span className="mr-2 font-medium">{t("reviewNote")}</span> {row.note}
        </p>
        <div>
          <h3 className="font-semibold">{t("reviewFields")}</h3>
          <p className="mt-1 text-xs text-ink-3">{t("reviewSelect")}</p>
          <div className="mt-2 divide-y divide-line rounded-control border border-line">
            {field.options.map((f) => {
              const disputed = row.disputed_fields.includes(f);
              return (
                <button
                  key={f}
                  aria-pressed={filter === f}
                  onClick={() => setFilter(filter === f ? null : f)}
                  className={
                    "grid w-full grid-cols-[6rem_1fr] items-baseline gap-2 px-3 py-2.5 text-left text-sm hover:bg-bg-sunk " +
                    (filter === f ? "bg-accent-soft" : "")
                  }
                >
                  <span className="text-ink-3">{t(fieldName(f))}</span>
                  <span>
                    {value(row, f)}
                    {disputed && <span className="ml-2 font-medium text-hot"> {t("refute")}</span>}
                    {prior && JSON.stringify(prior[f]) !== JSON.stringify(row[f]) && (
                      <span className="mt-1 block text-xs text-ink-3">
                        {t("reviewBefore")} · {value(prior, f)}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <details className="text-xs text-ink-3">
          <summary className="cursor-pointer">{t("reviewVersionHash")}</summary>
          <code className="block select-all">{row.sha256}</code>
        </details>
        <div className="flex flex-wrap items-baseline justify-between gap-1">
          <h3 ref={excerpts} tabIndex={-1} className="scroll-mt-28 font-semibold">
            {t("reviewProof")} · {proofs.length.toLocaleString(locale)}
            {filter && " · " + t(fieldName(filter))}
          </h3>
          {filter && (
            <button
              className="py-1 text-sm text-accent-ink hover:underline"
              onClick={() => setFilter(null)}
            >
              {t("reviewAllFields")}
            </button>
          )}
        </div>
      </div>
      {proofs.length === 0 && <p className="px-6 pb-6 text-sm text-ink-3">{t("reviewNoProof")}</p>}
      {proofs.map((proof) => (
        <Source
          key={row.sha256 + ":" + row.evidence.indexOf(proof)}
          proof={proof}
          locale={locale}
        />
      ))}
    </article>
  );
}
