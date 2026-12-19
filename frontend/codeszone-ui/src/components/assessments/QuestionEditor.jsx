import React, { useCallback, useEffect, useState } from "react";
import useLanguage from "../../i18n/useLanguage";
import api from "../../services/api";
import { DIFFICULTIES, LANGUAGES, TYPES, emptyQuestion, fromServer, toServer, validateQuestion } from "../../services/questionForm";
import { ErrorState, LoadingSkeleton } from "./AssessmentUI";
import "./Organizer.css";

// A plain <div>, not a <form>, because this editor is also used inside the assessment form.
function Input({ id, label, value, error, onChange, area, mono, wide, type = "text", maxLength }) {
  const props = {
    id: `qb-${id}`, value, maxLength: maxLength ?? (area ? 20000 : undefined),
    className: `cz-org-input ${mono ? "cz-qb-mono" : ""}`, "aria-invalid": Boolean(error),
    onChange: (e) => onChange(e.target.value),
  };
  return (
    <div className={`cz-org-field ${wide || area ? "wide" : ""}`}>
      <label htmlFor={props.id}>{label}</label>
      {area ? <textarea {...props} rows={4} spellCheck={!mono} /> : <input {...props} type={type} />}
      {error && <span className="cz-org-error" role="alert">{error}</span>}
    </div>
  );
}

export default function QuestionEditor({ editId, onSaved, onCancel }) {
  const { t, te } = useLanguage();
  const [q, setQ] = useState(() => (editId ? null : emptyQuestion()));
  const [loadError, setLoadError] = useState(false);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (!editId) return;
    api.get(`/questions/${encodeURIComponent(editId)}`)
      .then((r) => { setQ(fromServer(r.data)); setLoadError(false); })
      .catch(() => setLoadError(true));
  }, [editId]);

  useEffect(() => { load(); }, [load]);

  if (loadError) return <ErrorState onRetry={() => { setLoadError(false); load(); }} />;
  if (!q) return <LoadingSkeleton />;

  const c = q.content;
  const set = (key, value) => { setQ((p) => ({ ...p, [key]: value })); setErrors((e) => ({ ...e, [key]: undefined })); };
  const setC = (key, value) => { setQ((p) => ({ ...p, content: { ...p.content, [key]: value } })); setErrors((e) => ({ ...e, [key]: undefined })); };

  const field = (key, extra = {}) => (
    <Input id={key} label={t(`qb.f.${key}`)} value={q[key]} error={errors[key]} onChange={(v) => set(key, v)} {...extra} />
  );
  const detail = (key, extra = {}) => (
    <Input id={key} label={t(`qb.f.${key}`)} value={c[key]} error={errors[key]} onChange={(v) => setC(key, v)} {...extra} />
  );
  const select = (key, options, label, disabled) => (
    <div className="cz-org-field">
      <label htmlFor={`qb-${key}`}>{t(`qb.f.${key}`)}</label>
      <select id={`qb-${key}`} className="cz-org-input" value={q[key]} disabled={disabled} onChange={(e) => set(key, e.target.value)}>
        {options.map((o) => <option key={o} value={o}>{label(o)}</option>)}
      </select>
    </div>
  );

  const rows = (key, list, blank, render, max) => (
    <fieldset className="cz-qb-rows wide">
      <legend>{t(`qb.f.${key}`)}</legend>
      {list.map((item, i) => (
        <div className="cz-qb-row" key={i}>
          {render(item, i, (patch) => setC(key, list.map((x, n) => (n === i ? { ...x, ...patch } : x))))}
          <button type="button" className="cz-as-btn" onClick={() => setC(key, list.filter((_, n) => n !== i))}>{t("af.remove")}</button>
        </div>
      ))}
      {errors[key] && <p className="cz-org-error" role="alert">{errors[key]}</p>}
      {list.length < max && <button type="button" className="cz-as-btn" onClick={() => setC(key, [...list, { ...blank }])}>{t("qb.addRow")}</button>}
    </fieldset>
  );

  const cases = (key) => rows(key, c[key], { input: "", output: "" }, (item, i, patch) => (
    <>
      <textarea className="cz-org-input cz-qb-mono" rows={2} maxLength={20000} aria-label={`${t("qb.input")} ${i + 1}`} placeholder={t("qb.input")} value={item.input} onChange={(e) => patch({ input: e.target.value })} />
      <textarea className="cz-org-input cz-qb-mono" rows={2} maxLength={20000} aria-label={`${t("qb.output")} ${i + 1}`} placeholder={t("qb.output")} value={item.output} onChange={(e) => patch({ output: e.target.value })} />
    </>
  ), 50);

  const save = async () => {
    const found = validateQuestion(q);
    setErrors(Object.fromEntries(Object.entries(found).map(([k, key]) => [k, t(key)])));
    if (Object.keys(found).length) { setMessage(t("qb.fix")); return; }
    setBusy(true);
    setMessage("");
    try {
      const res = editId
        ? await api.put(`/questions/${encodeURIComponent(editId)}`, toServer(q))
        : await api.post("/questions", toServer(q));
      onSaved(res.data);
    } catch (err) {
      const fields = err.response?.data?.fields;
      if (fields) setErrors(fields);
      setMessage([err.response?.data?.message || t("org.failed"), fields?.size].filter(Boolean).join(" "));
      setBusy(false);
    }
  };

  return (
    <fieldset className="cz-glass-panel cz-org-group cz-as-stack" disabled={busy}>
      <legend>{t(editId ? "qb.edit" : "qb.new")}</legend>
      <div className="cz-org-grid">
        {select("type", TYPES, (o) => t(`qb.type.${o}`), Boolean(editId))}
        {field("title", { maxLength: 150 })}
        {field("category", { maxLength: 100 })}
        {select("difficulty", DIFFICULTIES, (o) => te("difficulty", o))}
        {field("marks", { type: "number" })}
        {field("negativeMarks", { type: "number" })}
        {field("timeLimitSeconds", { type: "number" })}
        {detail("description", { area: true })}
        {detail("instructions", { area: true })}

        {q.type === "MCQ" && (
          <>
            {rows("options", c.options, { text: "", correct: false }, (o, i, patch) => (
              <>
                <input className="cz-org-input" aria-label={`${t("qb.option")} ${i + 1}`} placeholder={`${t("qb.option")} ${i + 1}`} value={o.text} onChange={(e) => patch({ text: e.target.value })} />
                <label className="cz-af-check"><input type="checkbox" checked={o.correct} onChange={(e) => patch({ correct: e.target.checked })} /> {t("qb.correct")}</label>
              </>
            ), 10)}
            {detail("explanation", { area: true })}
          </>
        )}

        {q.type === "CODING" && (
          <>
            {detail("inputFormat", { area: true })}
            {detail("outputFormat", { area: true })}
            {detail("constraints", { area: true })}
            {cases("sampleCases")}
            {cases("hiddenCases")}
            <fieldset className="cz-qb-rows wide">
              <legend>{t("qb.f.languages")}</legend>
              <div className="cz-as-filters">
                {LANGUAGES.map((l) => (
                  <label className="cz-af-check" key={l}>
                    <input type="checkbox" checked={c.languages.includes(l)} onChange={(e) => setC("languages", e.target.checked ? [...c.languages, l] : c.languages.filter((x) => x !== l))} />
                    {t(`qb.lang.${l}`)}
                  </label>
                ))}
              </div>
              {errors.languages && <p className="cz-org-error" role="alert">{errors.languages}</p>}
            </fieldset>
            {c.languages.map((l) => (
              <Input key={l} id={`starter-${l}`} area mono label={`${t("qb.f.starterCode")}: ${t(`qb.lang.${l}`)}`} value={c.starterCode[l] || ""} onChange={(v) => setC("starterCode", { ...c.starterCode, [l]: v })} />
            ))}
            {detail("executionTimeLimitMs", { type: "number" })}
            {detail("memoryLimitMb", { type: "number" })}
          </>
        )}

        {q.type === "SQL" && (
          <>
            {detail("schemaSql", { area: true, mono: true })}
            {detail("expectedResult", { area: true, mono: true })}
            {detail("hiddenData", { area: true, mono: true })}
          </>
        )}

        {q.type === "OUTPUT" && (
          <>
            {detail("codeSnippet", { area: true, mono: true })}
            {detail("expectedOutput", { area: true, mono: true })}
            {detail("explanation", { area: true })}
          </>
        )}

        {q.type === "SUBJECTIVE" && detail("modelAnswer", { area: true })}
      </div>
      {message && <p className="cz-org-error" role="alert">{message}</p>}
      <div className="cz-as-filters">
        <button type="button" className="cz-as-btn primary" onClick={save}>{t("qb.save")}</button>
        <button type="button" className="cz-as-btn" onClick={onCancel}>{t("qb.close")}</button>
      </div>
    </fieldset>
  );
}
