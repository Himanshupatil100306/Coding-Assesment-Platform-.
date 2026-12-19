import React, { useCallback, useEffect, useState } from "react";
import useLanguage from "../../i18n/useLanguage";
import { DOC_TYPES, MAX_FILE_BYTES, ORG_TYPES, deleteApplication, downloadDocument, getMyApplication, submitApplication } from "../../services/organizer";
import { ErrorState, LoadingSkeleton } from "./AssessmentUI";
import "./Organizer.css";

const PERSONAL = [["fullName", "text", 100], ["email", "email", 255], ["mobile", "tel", 20], ["designation", "text", 100], ["profile", "area", 1000]];
const ORGANIZATION = [["organizationName", "text", 150], ["industry", "text", 100], ["organizationType", "select"], ["website", "url", 200], ["officialEmail", "email", 255], ["address", "area", 500], ["applicantRole", "text", 100]];

function Field({ name, type, max, value, error, onChange }) {
  const { t } = useLanguage();
  const id = `org-${name}`;
  const props = {
    id, name, value, onChange, className: "cz-org-input", required: name !== "website",
    readOnly: name === "email", "aria-invalid": Boolean(error), "aria-describedby": error ? `${id}-error` : undefined,
  };
  return (
    <div className={type === "area" ? "cz-org-field wide" : "cz-org-field"}>
      <label htmlFor={id}>{t(`org.f.${name}`)}</label>
      {type === "area" && <textarea {...props} rows={3} maxLength={max} minLength={name === "profile" ? 20 : undefined} />}
      {type === "select" && (
        <select {...props}>
          <option value="">{t("org.choose")}</option>
          {ORG_TYPES.map((o) => <option key={o} value={o}>{t(`org.type.${o}`)}</option>)}
        </select>
      )}
      {type !== "area" && type !== "select" && <input {...props} type={type} maxLength={max} />}
      {error && <span id={`${id}-error`} className="cz-org-error">{error}</span>}
    </div>
  );
}

function ApplicationForm({ data, onSaved, onCancelled }) {
  const { t } = useLanguage();
  const existing = data.application;
  const [values, setValues] = useState(() => {
    const initial = {};
    [...PERSONAL, ...ORGANIZATION].forEach(([n]) => { initial[n] = existing?.[n] || ""; });
    initial.fullName ||= data.accountName || "";
    initial.email = data.accountEmail;
    return initial;
  });
  const [files, setFiles] = useState({});
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const identityAllowed = Boolean(existing) || ["INDIVIDUAL_EDUCATOR", "OTHER"].includes(values.organizationType);
  const change = (e) => setValues((v) => ({ ...v, [e.target.name]: e.target.value }));

  const pick = (type, input) => {
    const file = input.files[0];
    let problem = "";
    if (file && !/\.(pdf|jpe?g|png)$/i.test(file.name)) problem = t("org.fileType");
    else if (file && file.size > MAX_FILE_BYTES) problem = t("org.fileSize");
    if (problem) input.value = "";
    setErrors((prev) => ({ ...prev, [type]: problem }));
    setFiles((prev) => ({ ...prev, [type]: problem ? undefined : file }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setMessage("");
    const chosen = DOC_TYPES.filter((d) => files[d] && (d !== "IDENTITY_DOCUMENT" || identityAllowed));
    if (!chosen.length) {
      setMessage(t(existing ? "org.needNewDocument" : "org.needDocument"));
      return;
    }
    const body = new FormData();
    Object.entries(values).filter(([k]) => k !== "email").forEach(([k, v]) => body.append(k, v));
    chosen.forEach((d) => body.append(d, files[d]));
    setBusy(true);
    try {
      onSaved(await submitApplication(body));
    } catch (err) {
      setErrors(err.response?.data?.fields || {});
      setMessage(err.response?.status === 413 ? t("org.fileSize") : err.response?.data?.message || t("org.failed"));
    } finally {
      setBusy(false);
    }
  };

  const group = (title, fields) => (
    <fieldset className="cz-glass-panel cz-org-group">
      <legend>{title}</legend>
      <div className="cz-org-grid">
        {fields.map(([n, type, max]) => <Field key={n} name={n} type={type} max={max} value={values[n]} error={errors[n]} onChange={change} />)}
      </div>
    </fieldset>
  );

  return (
    <form className="cz-as-stack" onSubmit={submit}>
      {group(t("org.personal"), PERSONAL)}
      {group(t("org.organization"), ORGANIZATION)}
      <fieldset className="cz-glass-panel cz-org-group">
        <legend>{t("org.documents")}</legend>
        <p className="cz-as-muted">{t("org.documentsHint")}</p>
        <div className="cz-org-grid">
          {DOC_TYPES.filter((d) => d !== "IDENTITY_DOCUMENT" || identityAllowed).map((d) => (
            <div className="cz-org-field" key={d}>
              <label htmlFor={`org-${d}`}>{t(`org.doc.${d}`)}</label>
              <input id={`org-${d}`} type="file" accept=".pdf,.jpg,.jpeg,.png" className="cz-org-input" onChange={(e) => pick(d, e.target)} />
              {errors[d] && <span className="cz-org-error" role="alert">{errors[d]}</span>}
            </div>
          ))}
        </div>
        <p className="cz-as-muted">{t("org.privacy")}</p>
      </fieldset>
      {message && <p className="cz-org-error" role="alert">{message}</p>}
      <div className="cz-as-filters">
        <button type="submit" className="cz-as-btn primary" disabled={busy}>
          {busy ? t("org.sending") : t(existing ? "org.resubmit" : "org.submit")}
        </button>
        {existing && <button type="button" className="cz-as-btn" disabled={busy} onClick={onCancelled}>{t("org.withdraw")}</button>}
      </div>
    </form>
  );
}

function StatusPanel({ application, onDelete, onDownload }) {
  const { t } = useLanguage();
  const { status, documents } = application;
  return (
    <div className="cz-glass-panel" aria-live="polite">
      <div className="cz-as-head">
        <h2>{application.organizationName}</h2>
        <span className={`cz-org-status ${status.toLowerCase()}`}>{t(`org.status.${status}`)}</span>
      </div>
      <p className="cz-as-muted">{t(`org.about.${status}`)}</p>
      <p className="cz-as-muted">{t("org.submittedAt")}: {new Date(application.submittedAt).toLocaleString()}</p>
      {application.reviewNote && <p><strong>{t("org.note")}:</strong> {application.reviewNote}</p>}
      <ul className="cz-org-docs">
        {documents.map((d) => (
          <li key={d.id}>
            <span>{t(`org.doc.${d.type}`)}: {d.originalName}</span>
            <button type="button" className="cz-as-btn" onClick={() => onDownload(d)}>{t("org.download")}</button>
          </li>
        ))}
      </ul>
      {(status === "PENDING" || documents.length > 0) && status !== "RESUBMISSION_REQUESTED" && (
        <button type="button" className="cz-as-btn" onClick={onDelete}>
          {t(status === "PENDING" ? "org.withdraw" : "org.deleteDocs")}
        </button>
      )}
    </div>
  );
}

export default function OrganizerApplication() {
  const { t } = useLanguage();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(() => {
    getMyApplication().then((d) => { setData(d); setFailed(false); }).catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    load();
    // pick up a reviewer's decision when the applicant returns to the tab
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);

  if (failed && !data) return <ErrorState onRetry={load} />;
  if (!data) return <LoadingSkeleton />;

  const application = data.application;
  const editing = data.canApply && (!application || application.status === "RESUBMISSION_REQUESTED");

  const remove = async () => {
    if (!window.confirm(t("org.confirmDelete"))) return;
    try {
      setData(await deleteApplication());
    } catch (err) {
      setMessage(err.response?.data?.message || t("org.failed"));
    }
  };
  const download = (d) =>
    downloadDocument(`/organizer/application/documents/${d.id}`, d.originalName).catch(() => setMessage(t("org.failed")));

  if (!data.canApply) return <div className="cz-glass-panel"><p>{t("org.adminNote")}</p></div>;

  return (
    <div className="cz-as-stack">
      {message && <p className="cz-org-error" role="alert">{message}</p>}
      {application && <StatusPanel application={application} onDelete={remove} onDownload={download} />}
      {editing && <ApplicationForm key={application?.id || "new"} data={data} onSaved={setData} onCancelled={remove} />}
    </div>
  );
}
