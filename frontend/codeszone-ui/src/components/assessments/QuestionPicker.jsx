import React, { useState } from "react";
import useLanguage from "../../i18n/useLanguage";
import QuestionEditor from "./QuestionEditor";
import { NO_FILTERS, QuestionFilters, QuestionMeta, useQuestions } from "./questionList";

/** The assessment form's question step: pick saved questions or write a new one. */
export default function QuestionPicker({ ids, totalMarks, error, onChange, onUseTotal }) {
  const { t } = useLanguage();
  const [filters, setFilters] = useState(NO_FILTERS);
  const bank = useQuestions(filters);
  const all = useQuestions(NO_FILTERS);
  const [creating, setCreating] = useState(false);

  const byId = new Map((all.questions || []).map((q) => [q.id, q]));
  const sum = ids.reduce((total, id) => total + (byId.get(id)?.marks || 0), 0);

  const move = (i) => {
    const next = [...ids];
    [next[i - 1], next[i]] = [next[i], next[i - 1]];
    onChange(next);
  };

  if (creating) {
    return <QuestionEditor onCancel={() => setCreating(false)} onSaved={(q) => {
      onChange([...ids, q.id]);
      setCreating(false);
      all.reload();
      bank.reload();
    }} />;
  }

  return (
    <div className="cz-as-stack">
      {error && <p className="cz-org-error" role="alert">{error}</p>}
      {(all.error || bank.error) && (
        <p className="cz-org-error" role="alert">
          {t("org.failed")} <button type="button" className="cz-as-btn" onClick={() => { all.reload(); bank.reload(); }}>{t("assess.retry")}</button>
        </p>
      )}
      <h3>{t("qb.selected", { n: ids.length, marks: sum })}</h3>
      {ids.length > 0 && all.questions && String(sum) !== totalMarks && (
        <p className="cz-org-error">
          {t("qb.mismatch", { marks: sum, total: totalMarks || "-" })}{" "}
          <button type="button" className="cz-as-btn" onClick={() => onUseTotal(String(sum))}>{t("qb.useTotal")}</button>
        </p>
      )}
      <ol className="cz-org-docs">
        {ids.map((id, i) => (
          <li key={id}>
            {byId.has(id) ? <QuestionMeta item={byId.get(id)} /> : <span>{id}</span>}
            <span className="cz-as-filters">
              {i > 0 && <button type="button" className="cz-as-btn" onClick={() => move(i)}>{t("qb.up")}</button>}
              <button type="button" className="cz-as-btn" onClick={() => onChange(ids.filter((x) => x !== id))}>{t("af.remove")}</button>
            </span>
          </li>
        ))}
      </ol>
      <div className="cz-as-head">
        <h3>{t("assess.bank")}</h3>
        <button type="button" className="cz-as-btn primary" onClick={() => setCreating(true)}>{t("qb.new")}</button>
      </div>
      <QuestionFilters filters={filters} categories={bank.categories} onChange={setFilters} />
      {bank.questions && !bank.questions.length && <p className="cz-as-muted">{t("qb.empty")}</p>}
      <ul className="cz-org-docs cz-af-list">
        {(bank.questions || []).map((q) => (
          <li key={q.id}>
            <QuestionMeta item={q} />
            <button type="button" className="cz-as-btn" disabled={ids.includes(q.id) || ids.length >= 200} onClick={() => onChange([...ids, q.id])}>
              {t(ids.includes(q.id) ? "qb.inUse" : "qb.select")}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
