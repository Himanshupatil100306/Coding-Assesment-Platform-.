import React, { useEffect, useId, useRef } from "react";
import { AlertTriangle, Building2, CalendarDays, ClipboardList, Clock, ListChecks, Plus, Users } from "lucide-react";
import useLanguage from "../../i18n/useLanguage";

function useFormatDate() {
  const { t, language } = useLanguage();
  return (value) => {
    const date = value ? new Date(value) : null;
    if (!date || Number.isNaN(date.getTime())) return t("assess.notScheduled");
    const options = { dateStyle: "medium", timeStyle: "short" };
    try {
      return date.toLocaleString(language, options);
    } catch {
      return date.toLocaleString(undefined, options);
    }
  };
}

export function StatCard({ tone, icon, label, value, hint }) {
  return (
    <div className={`cz-stat-card ${tone}`}>
      <div className="cz-stat-top">
        <div className="cz-stat-icon cz-as-stat-icon" aria-hidden="true">{icon}</div>
        <div>
          <div className="cz-as-label">{label}</div>
          <div className="cz-stat-value">{value}</div>
        </div>
      </div>
      <div className="cz-stat-sub">{hint}</div>
    </div>
  );
}

export function Section({ title, action, children }) {
  const id = useId();
  return (
    <section className="cz-glass-panel" aria-labelledby={id}>
      <div className="cz-as-head">
        <h2 id={id}>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function StatusBadge({ status }) {
  const { t } = useLanguage();
  return <span className={`cz-as-badge ${String(status).toLowerCase()}`}>{t(`assess.status.${status}`)}</span>;
}

function Facts({ item }) {
  const { t } = useLanguage();
  const formatDate = useFormatDate();
  const facts = [
    [t("assess.organization"), item.organization || t("assess.noOrganization"), Building2],
    [t("assess.examDate"), formatDate(item.examDate), CalendarDays],
    [t("assess.duration"), t("assess.minutes", { n: item.durationMinutes ?? 0 }), Clock],
    [t("assess.questions"), item.totalQuestions ?? 0, ListChecks],
    [t("assess.participants"), item.participants ?? 0, Users],
  ];
  return (
    <dl className="cz-as-facts">
      {facts.map(([label, value, Icon]) => (
        <div key={label}>
          <dt><Icon size={13} aria-hidden="true" /> {label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function AssessmentCard({ item, onView }) {
  const { t } = useLanguage();
  return (
    <article className="cz-as-card">
      <div className="cz-as-head">
        <h3>{item.title}</h3>
        <StatusBadge status={item.status} />
      </div>
      <Facts item={item} />
      <button type="button" className="cz-as-btn" onClick={() => onView(item)} aria-label={`${t("assess.viewDetails")}: ${item.title}`}>
        {t("assess.viewDetails")}
      </button>
    </article>
  );
}

export function CardList({ items, onView, emptyText }) {
  if (!items.length) return <p className="cz-as-muted">{emptyText}</p>;
  return (
    <div className="cz-as-cards">
      {items.map((item) => <AssessmentCard key={item.id} item={item} onView={onView} />)}
    </div>
  );
}

export function DetailsDialog({ item, onClose, children }) {
  const { t } = useLanguage();
  const ref = useRef(null);
  const id = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog ref={ref} className="cz-as-dialog" aria-labelledby={id} onClose={onClose}>
      <div className="cz-as-head">
        <h2 id={id}>{item.title}</h2>
        <StatusBadge status={item.status} />
      </div>
      <Facts item={item} />
      <p className="cz-as-muted">{t("af.id")}: {item.id}</p>
      <div className="cz-as-filters" style={{ marginBottom: 12 }}>{children}</div>
      <button type="button" className="cz-as-btn" onClick={() => ref.current.close()}>{t("assess.close")}</button>
    </dialog>
  );
}

export function ResultsTable({ rows }) {
  const { t } = useLanguage();
  const formatDate = useFormatDate();
  if (!rows.length) return <p className="cz-as-muted">{t("assess.empty.section")}</p>;
  return (
    <div className="cz-as-scroll">
      <table className="cz-as-table">
        <thead>
          <tr>
            {["assessment", "participants", "avg", "date"].map((key) => (
              <th key={key} scope="col">{t(`assess.res.${key}`)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td><strong>{row.title}</strong></td>
              <td>{row.participants}</td>
              <td>
                <span className="cz-as-score">
                  <span className="cz-as-score-bar" aria-hidden="true"><span style={{ width: `${Math.min(100, Math.max(0, Number(row.averageScore) || 0))}%` }} /></span>
                  {row.averageScore}%
                </span>
              </td>
              <td>{formatDate(row.date)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ActivityList({ items }) {
  const { t } = useLanguage();
  const formatDate = useFormatDate();
  if (!items.length) return <p className="cz-as-muted">{t("assess.empty.activity")}</p>;
  return (
    <ul className="cz-as-activity">
      {items.map((a) => (
        <li key={a.id}>
          <span>{a.message}</span>
          <time className="cz-as-muted" dateTime={a.date}>{formatDate(a.date)}</time>
        </li>
      ))}
    </ul>
  );
}

export function EmptyState({ onCreate }) {
  const { t } = useLanguage();
  return (
    <div className="cz-glass-panel cz-as-state">
      <div className="cz-as-state-icon" aria-hidden="true"><ClipboardList size={34} /></div>
      <h2>{t("assess.empty.title")}</h2>
      <p className="cz-as-muted">{t("assess.empty.text")}</p>
      <button type="button" className="cz-as-btn primary" onClick={onCreate}>
        <Plus size={16} aria-hidden="true" /> {t("assess.empty.cta")}
      </button>
    </div>
  );
}

export function ErrorState({ onRetry }) {
  const { t } = useLanguage();
  return (
    <div className="cz-glass-panel cz-as-state" role="alert">
      <div className="cz-as-state-icon danger" aria-hidden="true"><AlertTriangle size={34} /></div>
      <h2>{t("assess.error.title")}</h2>
      <p className="cz-as-muted">{t("assess.error.text")}</p>
      <button type="button" className="cz-as-btn primary" onClick={onRetry}>{t("assess.retry")}</button>
    </div>
  );
}

export function LoadingSkeleton() {
  const { t } = useLanguage();
  const blocks = (count, className) =>
    Array.from({ length: count }, (_, i) => <div key={i} className={`cz-as-skeleton ${className}`} />);
  return (
    <div role="status" aria-label={t("assess.loading")} className="cz-as-stack">
      <div className="cz-stats-grid">{blocks(4, "stat")}</div>
      <div className="cz-as-cards">{blocks(4, "card")}</div>
    </div>
  );
}
