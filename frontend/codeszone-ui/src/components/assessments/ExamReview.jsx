import React, { useCallback, useEffect, useState } from "react";
import useLanguage from "../../i18n/useLanguage";
import api from "../../services/api";
import "./Organizer.css";

const DECISIONS = ["NO_CONCERN", "FOLLOW_UP", "CONCERN_CONFIRMED"];
const when = (v) => (v ? new Date(v).toLocaleString() : "-");

function Attempt({ base, id, onSaved, onError }) {
  const { t } = useLanguage();
  const [data, setData] = useState(null);
  const [decision, setDecision] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    api.get(`${base}/${id}`).then((r) => {
      setData(r.data);
      setDecision(r.data.reviewDecision || "");
      setNote(r.data.reviewNote || "");
    }).catch(onError);
  }, [base, id, onError]);

  if (!data) return null;
  const save = () => api.put(`${base}/${id}`, { decision, note }).then(onSaved).catch(onError);

  return (
    <div className="cz-as-stack">
      <p className="cz-as-muted">{t("review.disclaimer")}</p>
      <ul>
        {data.events.map((e, n) => (
          <li key={n}>{when(e.at)}: {t(`review.event.${e.type}`)}{e.durationSeconds != null ? ` (${e.durationSeconds} s)` : ""}</li>
        ))}
      </ul>
      {!data.events.length && <p className="cz-as-muted">{t("review.noEvents")}</p>}
      {data.coding.map((c, n) => (
        <details key={n}>
          <summary>
            {c.title} ({c.language}): {c.evaluated
              ? `${t(`exam.verdict.${c.verdict}`)}, ${t("exam.hiddenPassed", { n: c.passed, total: c.total })}, ${c.score} / ${c.marks}`
              : t("review.notEvaluated")}
          </summary>
          <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{c.code}</pre>
        </details>
      ))}
      {data.status !== "IN_PROGRESS" && (
        <div className="cz-org-grid">
          <label className="cz-org-field">
            {t("review.decision")}
            <select className="cz-org-input" value={decision} onChange={(e) => setDecision(e.target.value)}>
              <option value="">{t("org.choose")}</option>
              {DECISIONS.map((d) => <option key={d} value={d}>{t(`review.d.${d}`)}</option>)}
            </select>
          </label>
          <label className="cz-org-field">
            {t("review.note")}
            <textarea className="cz-org-input" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <button type="button" className="cz-as-btn primary" disabled={!decision} onClick={save}>{t("review.save")}</button>
        </div>
      )}
    </div>
  );
}

/** Attempts of one assessment: recorded events, coding marks and the organizer's own judgement. */
export default function ExamReview({ id }) {
  const { t } = useLanguage();
  const base = `/assessments/${id}/review`;
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const [message, setMessage] = useState("");

  const fail = useCallback((err) => setMessage(err.response?.data?.message || t("org.failed")), [t]);
  const load = useCallback(() => api.get(base).then((r) => setData(r.data)).catch(fail), [base, fail]);

  useEffect(() => { load(); }, [load]);

  if (!data) return message ? <p className="cz-org-error" role="alert">{message}</p> : null;

  const saveSettings = (next) => api.put(`${base}/settings`, {
    showEventWarnings: next.showEventWarnings, reviewThreshold: next.reviewThreshold,
  }).then(() => { setMessage(t("review.saved")); load(); }).catch(fail);

  return (
    <fieldset className="cz-glass-panel cz-org-group">
      <legend>{t("review.title")}</legend>
      {message && <p className="cz-as-muted" role="status">{message}</p>}
      <div className="cz-org-grid">
        <label>
          <input type="checkbox" checked={data.showEventWarnings}
            onChange={(e) => saveSettings({ ...data, showEventWarnings: e.target.checked })} /> {t("review.warnings")}
        </label>
        <label className="cz-org-field">
          {t("review.threshold")}
          <input key={data.reviewThreshold} className="cz-org-input" type="number" min="1" max="100" defaultValue={data.reviewThreshold}
            onBlur={(e) => {
              const n = Number(e.target.value);
              if (n >= 1 && n <= 100 && n !== data.reviewThreshold) saveSettings({ ...data, reviewThreshold: Math.round(n) });
            }} />
        </label>
      </div>
      <button type="button" className="cz-as-btn" onClick={load}>{t("inv.refresh")}</button>
      {!data.attempts.length && <p className="cz-as-muted">{t("review.none")}</p>}
      <ul className="cz-org-docs">
        {data.attempts.map((a) => (
          <li key={a.id} style={{ display: "block" }}>
            <strong>{a.email}</strong> #{a.attemptNo}{" "}
            {a.needsReview && !a.reviewDecision && <span className="cz-org-status">{t("review.needs")}</span>}
            {a.reviewDecision && <span className="cz-org-status">{t(`review.d.${a.reviewDecision}`)}</span>}
            <div className="cz-as-muted">
              {when(a.startedAt)} - {when(a.submittedAt)}
              {Object.entries(a.eventCounts).map(([type, n]) => ` · ${t(`review.event.${type}`)}: ${n}`).join("")}
            </div>
            <button type="button" className="cz-as-btn" aria-expanded={open === a.id} onClick={() => setOpen(open === a.id ? null : a.id)}>
              {t("review.open")}
            </button>
            {open === a.id && <Attempt base={base} id={a.id} onError={fail} onSaved={() => { setMessage(t("review.saved")); load(); }} />}
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
