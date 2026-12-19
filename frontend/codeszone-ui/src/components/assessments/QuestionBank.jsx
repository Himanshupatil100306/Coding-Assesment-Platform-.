import React, { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import useLanguage from "../../i18n/useLanguage";
import api from "../../services/api";
import { ErrorState, LoadingSkeleton } from "./AssessmentUI";
import QuestionEditor from "./QuestionEditor";
import { NO_FILTERS, QuestionFilters, QuestionMeta, useQuestions } from "./questionList";
import "./Organizer.css";

/** Shows the server's candidate-safe version of a question (no answers or hidden tests). */
function Preview({ data, onClose }) {
  const { t } = useLanguage();
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  const text = (value) => {
    if (Array.isArray(value)) return value.map((v) => (typeof v === "string" ? v : `${t("qb.input")}: ${v.input}\n${t("qb.output")}: ${v.output}`)).join("\n");
    if (value && typeof value === "object") return Object.entries(value).map(([k, v]) => `${k}:\n${v}`).join("\n\n");
    return String(value);
  };
  const entries = Object.entries(data).filter(([, v]) => v !== null && v !== "" && text(v) !== "");
  return (
    <dialog ref={ref} className="cz-as-dialog" aria-label={t("qb.preview")} onClose={onClose}>
      <h2>{t("qb.preview")}</h2>
      <p className="cz-as-muted">{t("qb.previewNote")}</p>
      <dl>
        {entries.map(([key, value]) => (
          <div key={key}><dt className="cz-as-muted">{t(`qb.f.${key}`)}</dt><dd className="cz-af-pre">{text(value)}</dd></div>
        ))}
      </dl>
      <button type="button" className="cz-as-btn" onClick={() => ref.current.close()}>{t("assess.close")}</button>
    </dialog>
  );
}

export default function QuestionBank() {
  const { t } = useLanguage();
  const [filters, setFilters] = useState(NO_FILTERS);
  const { questions, categories, error, reload } = useQuestions(filters);
  const [editing, setEditing] = useState(null); // { id } while the editor is open
  const [preview, setPreview] = useState(null);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [importing, setImporting] = useState(false);

  const importProblems = async () => {
    setMessage("");
    setNotice("");
    setImporting(true);
    try {
      const { data } = await api.post("/questions/import-problems");
      setNotice(t("qb.importDone", { n: data.added, s: data.alreadyInBank, k: data.skipped.length }));
      reload();
    } catch (err) {
      setMessage(err.response?.data?.message || t("org.failed"));
    } finally {
      setImporting(false);
    }
  };
  const run = async (action) => {
    setMessage("");
    try {
      await action();
    } catch (err) {
      setMessage(err.response?.data?.message || t("org.failed"));
    }
  };

  const remove = (item) => {
    if (!window.confirm(t("qb.confirmDelete", { title: item.title }))) return;
    run(async () => { await api.delete(`/questions/${item.id}`); reload(); });
  };

  if (editing) {
    return <QuestionEditor key={editing.id || "new"} editId={editing.id} onCancel={() => setEditing(null)}
      onSaved={() => { setEditing(null); reload(); }} />;
  }

  return (
    <div className="cz-as-stack">
      <div className="cz-as-filters">
        <button type="button" className="cz-as-btn primary" onClick={() => setEditing({ id: null })}>{t("qb.new")}</button>
        <button type="button" className="cz-as-btn" disabled={importing} onClick={importProblems}>
          <Download size={15} aria-hidden="true" /> {t(importing ? "qb.importing" : "qb.import")}
        </button>
      </div>
      <QuestionFilters filters={filters} categories={categories} onChange={setFilters} />
      {notice && <p className="cz-as-muted" role="status">{notice}</p>}
      {message && <p className="cz-org-error" role="alert">{message}</p>}
      {error && <ErrorState onRetry={reload} />}
      {!error && !questions && <LoadingSkeleton />}
      {questions && !questions.length && <p className="cz-as-muted">{t("qb.empty")}</p>}
      {questions?.length > 0 && (
        <div className="cz-glass-panel">
          <ul className="cz-org-docs">
            {questions.map((item) => (
              <li key={item.id}>
                <QuestionMeta item={item} />
                <span className="cz-as-filters">
                  <button type="button" className="cz-as-btn" onClick={() => run(async () => setPreview((await api.get(`/questions/${item.id}/preview`)).data))}>{t("qb.preview")}</button>
                  <button type="button" className="cz-as-btn" onClick={() => setEditing({ id: item.id })}>{t("qb.editShort")}</button>
                  <button type="button" className="cz-as-btn" onClick={() => remove(item)}>{t("qb.delete")}</button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {preview && <Preview data={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}
