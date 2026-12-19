import React, { useCallback, useEffect, useState } from "react";
import useLanguage from "../../i18n/useLanguage";
import api from "../../services/api";
import { DIFFICULTIES, LANGUAGES, TYPES } from "../../services/questionForm";

export const NO_FILTERS = { search: "", type: "", difficulty: "", language: "", category: "" };

/** Loads the organizer's questions; the server does the searching and filtering. */
export function useQuestions(filters) {
  const [state, setState] = useState({ questions: null, categories: [], error: false });
  const [attempt, setAttempt] = useState(0);
  const { search, type, difficulty, language, category } = filters;

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      api.get("/questions", { params: { search, type, difficulty, language, category } })
        .then((r) => { if (!cancelled) setState({ ...r.data, error: false }); })
        .catch(() => { if (!cancelled) setState({ questions: null, categories: [], error: true }); });
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [search, type, difficulty, language, category, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, reload };
}

export function QuestionFilters({ filters, categories, onChange }) {
  const { t, te } = useLanguage();
  const select = (key, options, label) => (
    <select className="cz-org-input" aria-label={t(`qb.f.${key}`)} value={filters[key]} onChange={(e) => onChange({ ...filters, [key]: e.target.value })}>
      <option value="">{t(`qb.all.${key}`)}</option>
      {options.map((o) => <option key={o} value={o}>{label(o)}</option>)}
    </select>
  );
  return (
    <div className="cz-org-grid">
      <input type="search" className="cz-org-input" placeholder={t("qb.search")} aria-label={t("qb.search")} value={filters.search} onChange={(e) => onChange({ ...filters, search: e.target.value })} />
      {select("type", TYPES, (o) => t(`qb.type.${o}`))}
      {select("difficulty", DIFFICULTIES, (o) => te("difficulty", o))}
      {select("language", LANGUAGES, (o) => t(`qb.lang.${o}`))}
      {select("category", categories, (o) => o)}
    </div>
  );
}

export function QuestionMeta({ item }) {
  const { t, te } = useLanguage();
  const parts = [
    t(`qb.type.${item.type}`), te("difficulty", item.difficulty), t("qb.marksN", { n: item.marks }),
    item.category, item.languages.map((l) => t(`qb.lang.${l}`)).join(", "),
  ];
  return (
    <span>
      <strong>{item.title}</strong>
      <br />
      <span className="cz-as-muted">{parts.filter(Boolean).join(" · ")}</span>
    </span>
  );
}
