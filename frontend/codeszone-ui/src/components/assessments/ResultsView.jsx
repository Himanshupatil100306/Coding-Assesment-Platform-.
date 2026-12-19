import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, Trophy } from "lucide-react";
import useLanguage from "../../i18n/useLanguage";
import api from "../../services/api";
import { ErrorState, LoadingSkeleton, Section } from "./AssessmentUI";
import "./ResultsView.css";

const when = (v) => (v ? new Date(v).toLocaleString() : "-");
const num = (v) => (v === null || v === undefined ? "-" : Number(v).toString());

function Stat({ label, value }) {
  return (
    <div className="cz-rs-stat">
      <span className="cz-rs-stat-value">{value}</span>
      <span className="cz-as-muted">{label}</span>
    </div>
  );
}

function Verdict({ row }) {
  const { t } = useLanguage();
  if (row.gradingPending) return <span className="cz-as-badge scheduled">{t("res.grading")}</span>;
  if (row.passed === null) return <span className="cz-as-badge">{t("res.noPassMark")}</span>;
  return <span className={`cz-as-badge ${row.passed ? "live" : "cancelled"}`}>{t(row.passed ? "res.passed" : "res.failed")}</span>;
}

/** Candidate results of one assessment. Marks are worked out on the server; this only displays them. */
function Candidates({ id }) {
  const { t } = useLanguage();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    api.get(`/assessments/${encodeURIComponent(id)}/results`)
      .then((r) => { setData(r.data); setError(false); })
      .catch(() => setError(true));
  }, [id]);

  useEffect(() => { load(); }, [load]);

  // Coding answers are marked a few seconds after submission, so keep checking until they are done.
  const waiting = data?.summary?.gradingPending;
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [waiting, load]);

  if (error) return <ErrorState onRetry={load} />;
  if (!data) return <LoadingSkeleton />;

  const { summary, candidates, assessment } = data;
  return (
    <div className="cz-as-stack">
      <div className="cz-rs-stats">
        <Stat label={t("res.submitted")} value={`${summary.submitted} / ${summary.invited}`} />
        <Stat label={t("res.average")} value={`${num(summary.average)}%`} />
        <Stat label={t("res.highest")} value={summary.highest === null ? "-" : `${num(summary.highest)} / ${num(assessment.totalMarks)}`} />
        <Stat label={t("res.passRate")} value={summary.passRate === null ? "-" : `${num(summary.passRate)}%`} />
      </div>
      {waiting && <p className="cz-as-muted" role="status">{t("res.gradingNote")}</p>}
      <div className="cz-as-filters">
        <button type="button" className="cz-as-btn" onClick={load}><RefreshCw size={15} aria-hidden="true" /> {t("inv.refresh")}</button>
      </div>
      {!candidates.length ? <p className="cz-as-muted">{t("res.none")}</p> : (
        <div className="cz-as-scroll">
          <table className="cz-as-table">
            <thead>
              <tr>
                {["rank", "candidate", "attempt", "submittedAt", "score", "percent", "result"].map((k) => (
                  <th key={k} scope="col">{t(`res.${k}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {candidates.map((c, i) => (
                <tr key={c.attemptId}>
                  <td>{i === 0 && !c.gradingPending ? <Trophy size={16} aria-label="1" /> : i + 1}</td>
                  <td>
                    <strong>{c.name}</strong>
                    <div className="cz-as-muted">{c.email}</div>
                  </td>
                  <td>#{c.attemptNo}</td>
                  <td>{when(c.submittedAt)}</td>
                  <td>
                    {num(c.score)} / {num(c.totalMarks)}
                    <div className="cz-as-muted">{t("res.breakdown", { c: c.correct, w: c.wrong, s: c.skipped })}</div>
                    {c.manualQuestions > 0 && <div className="cz-as-muted">{t("res.manual", { n: c.manualQuestions })}</div>}
                  </td>
                  <td>{num(c.percent)}%</td>
                  <td><Verdict row={c} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** The Results page: pick an assessment, see every candidate who submitted. */
export default function ResultsView({ rows }) {
  const { t } = useLanguage();
  const [picked, setPicked] = useState(null);
  const selected = rows.some((r) => r.id === picked) ? picked : rows[0]?.id;

  if (!rows.length) {
    return (
      <Section title={t("assess.sec.results")}>
        <div className="cz-rs-empty">
          <Trophy size={34} aria-hidden="true" />
          <p className="cz-as-muted">{t("res.empty")}</p>
        </div>
      </Section>
    );
  }

  return (
    <div className="cz-as-stack">
      <Section title={t("assess.sec.results")}>
        <div className="cz-rs-picker" role="group" aria-label={t("res.assessment")}>
          {rows.map((r) => (
            <button key={r.id} type="button" aria-pressed={r.id === selected}
              className={`cz-rs-chip ${r.id === selected ? "active" : ""}`} onClick={() => setPicked(r.id)}>
              <strong>{r.title}</strong>
              <span className="cz-as-muted">{t("res.chip", { n: r.participants, avg: r.averageScore })}</span>
            </button>
          ))}
        </div>
      </Section>
      <Section title={t("res.candidates")}>
        <Candidates key={selected} id={selected} />
      </Section>
    </div>
  );
}
