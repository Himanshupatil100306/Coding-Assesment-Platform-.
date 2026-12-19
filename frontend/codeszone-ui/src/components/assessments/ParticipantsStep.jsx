import React, { useState } from "react";
import useLanguage from "../../i18n/useLanguage";
import { addEmails } from "../../services/assessmentForm";

export default function ParticipantsStep({ list, error, onChange }) {
  const { t } = useLanguage();
  const [text, setText] = useState("");
  const [report, setReport] = useState("");

  const add = (input, csv) => {
    const r = addEmails(list, input, csv);
    onChange(r.list);
    const parts = [t("af.added", { n: r.added })];
    if (r.duplicates) parts.push(t("af.duplicates", { n: r.duplicates }));
    if (r.invalid.length) parts.push(t("af.invalid", { list: r.invalid.slice(0, 5).join(", "), n: r.invalid.length }));
    if (r.overLimit) parts.push(t("af.overLimit", { n: r.overLimit }));
    setReport(parts.join(" "));
    return r;
  };

  const addTyped = () => {
    if (!text.trim()) return;
    const r = add(text, false);
    setText(r.invalid.join("\n")); // keep the bad ones so they can be fixed
  };

  const upload = async (input) => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    if (!/\.csv$/i.test(file.name) || file.size > 1024 * 1024) {
      setReport(t("af.badCsv"));
      return;
    }
    try {
      add(await file.text(), true);
    } catch {
      setReport(t("af.badCsv"));
    }
  };

  return (
    <div className="cz-as-stack">
      <label className="cz-org-field">
        {t("af.emails")}
        <textarea className="cz-org-input" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="cz-as-filters">
        <button type="button" className="cz-as-btn primary" onClick={addTyped}>{t("af.add")}</button>
      </div>
      <label className="cz-org-field">
        {t("af.csv")}
        <input type="file" accept=".csv,text/csv" className="cz-org-input" onChange={(e) => upload(e.target)} />
      </label>
      <p className="cz-as-muted" role="status">{report}</p>
      {error && <p className="cz-org-error" role="alert">{error}</p>}
      <div className="cz-as-head">
        <h3>{t("assess.participants")} ({list.length})</h3>
        {list.length > 0 && <button type="button" className="cz-as-btn" onClick={() => onChange([])}>{t("af.removeAll")}</button>}
      </div>
      <ul className="cz-org-docs cz-af-list">
        {list.map((email) => (
          <li key={email}>
            <span>{email}</span>
            <button type="button" className="cz-as-btn" aria-label={`${t("af.remove")} ${email}`} onClick={() => onChange(list.filter((x) => x !== email))}>
              {t("af.remove")}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
