import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, FileText, XCircle } from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import { downloadDocument } from "../services/organizer";
import { ErrorState, LoadingSkeleton, Section, StatCard } from "./assessments/AssessmentUI";
import "./assessments/Assessments.css";
import "./assessments/Organizer.css";

const STATUSES = ["PENDING", "RESUBMISSION_REQUESTED", "APPROVED", "REJECTED", "REVOKED"];
const NEXT = {
  PENDING: ["APPROVED", "RESUBMISSION_REQUESTED", "REJECTED"],
  APPROVED: ["REVOKED"],
  REJECTED: ["RESUBMISSION_REQUESTED"],
  REVOKED: ["RESUBMISSION_REQUESTED"],
  RESUBMISSION_REQUESTED: ["REJECTED"],
};
const PERSONAL = ["fullName", "email", "mobile", "designation", "profile"];
const ORGANIZATION = ["organizationName", "industry", "organizationType", "website", "officialEmail", "address", "applicantRole"];
const STATS = [["total", "purple", FileText], ["pending", "amber", Clock], ["approved", "teal", CheckCircle2], ["rejected", "blue", XCircle]];
const BASE = "/admin/organizer-applications";

const when = (value) => new Date(value).toLocaleString();

function Status({ value }) {
  const { t } = useLanguage();
  return <span className={`cz-org-status ${value.toLowerCase()}`}>{t(`org.status.${value}`)}</span>;
}

function Details({ item, onChange, onClose, onError, onDelete }) {
  const { t } = useLanguage();
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async (path, body, clear) => {
    onError("");
    setBusy(true);
    try {
      const res = await api.post(`${BASE}/${item.id}/${path}`, body);
      clear("");
      onChange(res.data);
    } catch (err) {
      onError(err.response?.data?.message || t("org.failed"));
    } finally {
      setBusy(false);
    }
  };

  const decide = (status) => {
    if (status !== "APPROVED" && !reason.trim()) {
      onError(t("org.reasonRequired"));
      return;
    }
    if (window.confirm(`${t(`org.action.${status}`)}: ${item.organizationName}?`)) {
      send("decision", { status, note: reason }, setReason);
    }
  };

  const facts = (fields) => (
    <dl className="cz-as-facts">
      {fields.map((f) => (
        <div key={f}>
          <dt>{t(`org.f.${f}`)}</dt>
          <dd>{f === "organizationType" ? t(`org.type.${item[f]}`) : item[f] || "-"}</dd>
        </div>
      ))}
    </dl>
  );

  const decisions = item.notes.filter((n) => n.kind);
  const internal = item.notes.filter((n) => !n.kind);

  return (
    <div className="cz-as-stack">
      <div className="cz-as-head">
        <button type="button" className="cz-as-btn" onClick={onClose}>{t("org.backToList")}</button>
        <Status value={item.status} />
      </div>
      {item.reviewedByName && <p className="cz-as-muted">{t("org.reviewedBy")}: {item.reviewedByName} · {when(item.decidedAt)}</p>}
      <Section title={t("org.personal")}>{facts(PERSONAL)}</Section>
      <Section title={t("org.organization")}>{facts(ORGANIZATION)}</Section>

      <Section title={t("org.uploaded")}>
        {!item.documents.length && <p className="cz-as-muted">{t("assess.empty.section")}</p>}
        <ul className="cz-org-docs">
          {item.documents.map((d) => (
            <li key={d.id}>
              <span>{t(`org.doc.${d.type}`)}: {d.originalName} ({Math.ceil(d.sizeBytes / 1024)} KB, {when(d.uploadedAt)})</span>
              <button type="button" className="cz-as-btn" onClick={() => downloadDocument(`${BASE}/${item.id}/documents/${d.id}`, d.originalName).catch(() => onError(t("org.failed")))}>
                {t("org.download")}
              </button>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t("org.decision")}>
        <label className="cz-org-field">
          {t("org.reason")}
          <textarea className="cz-org-input" rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <div className="cz-as-filters" style={{ marginTop: 12 }}>
          {NEXT[item.status].map((s) => (
            <button key={s} type="button" className="cz-as-btn primary" disabled={busy} onClick={() => decide(s)}>{t(`org.action.${s}`)}</button>
          ))}
          <button type="button" className="cz-as-btn" disabled={busy} onClick={() => onDelete(item)}>{t("org.adminDelete")}</button>
        </div>
      </Section>

      <Section title={t("org.internal")}>
        <label className="cz-org-field">
          {t("org.internalHint")}
          <textarea className="cz-org-input" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <button type="button" className="cz-as-btn" style={{ marginTop: 12 }} disabled={busy || !note.trim()} onClick={() => send("notes", { note }, setNote)}>
          {t("org.addNote")}
        </button>
        <ul className="cz-as-activity">
          {internal.map((n) => (
            <li key={n.id}><span>{n.text}</span><span className="cz-as-muted">{n.actor} · {when(n.createdAt)}</span></li>
          ))}
        </ul>
      </Section>

      <Section title={t("org.history")}>
        <ul className="cz-as-activity">
          {decisions.map((n) => (
            <li key={`n${n.id}`}><span><strong>{t(`org.status.${n.kind}`)}:</strong> {n.text}</span><span className="cz-as-muted">{n.actor} · {when(n.createdAt)}</span></li>
          ))}
        </ul>
        <h3>{t("org.audit")}</h3>
        <ul className="cz-as-activity">
          {item.audit.map((a) => (
            <li key={a.id}><span>{a.kind.replaceAll("_", " ")} {a.text}</span><span className="cz-as-muted">{a.actor} · {when(a.createdAt)}</span></li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

export default function AdminOrganizers() {
  const { t } = useLanguage();
  const [filter, setFilter] = useState("");
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState(null);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(() => {
    Promise.all([api.get(`${BASE}/stats`), api.get(BASE)])
      .then(([stats, list]) => { setData({ stats: stats.data, rows: list.data }); setFailed(false); })
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => { load(); }, [load]);

  const open = (id) => {
    setMessage("");
    api.get(`${BASE}/${id}`)
      .then((r) => setSelected(r.data))
      .catch((e) => setMessage(e.response?.data?.message || t("org.failed")));
  };

  const remove = async (item) => {
    if (!window.confirm(t("org.adminDeleteConfirm", { name: item.fullName, organization: item.organizationName }))) return;
    setMessage("");
    setNotice("");
    try {
      await api.delete(`${BASE}/${item.id}`);
      setSelected(null);
      setNotice(t("org.adminDeleted"));
      load();
    } catch (err) {
      setMessage(err.response?.data?.message || t("org.failed"));
    }
  };

  if (failed) return <ErrorState onRetry={() => { setFailed(false); load(); }} />;
  if (!data) return <LoadingSkeleton />;

  const rows = filter ? data.rows.filter((r) => r.status === filter) : data.rows;

  return (
    <div className="cz-as-stack">
      <h2 className="cz-as-title">{t("org.adminTitle")}</h2>
      {message && <p className="cz-org-error" role="alert">{message}</p>}
      {notice && <p className="cz-as-muted" role="status">{notice}</p>}
      {selected ? (
        <Details key={selected.id} item={selected} onError={setMessage} onDelete={remove}
          onChange={(next) => { setSelected(next); load(); }}
          onClose={() => { setSelected(null); setMessage(""); load(); }} />
      ) : (
        <>
          <div className="cz-stats-grid">
            {STATS.map(([key, tone, Icon]) => (
              <StatCard key={key} tone={tone} icon={<Icon size={22} />} label={t(`org.stat.${key}`)} value={data.stats[key]} />
            ))}
          </div>
          <Section title={t("org.applications")} action={
            <select className="cz-org-input" style={{ width: "auto" }} aria-label={t("org.col.status")} value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">{t("assess.filter.ALL")}</option>
              {STATUSES.map((s) => <option key={s} value={s}>{t(`org.status.${s}`)}</option>)}
            </select>
          }>
            {!rows.length ? <p className="cz-as-muted">{t("assess.empty.section")}</p> : (
              <div className="cz-as-scroll">
                <table className="cz-as-table">
                  <thead>
                    <tr>{["name", "organization", "industry", "date", "status", "action"].map((c) => <th key={c} scope="col">{t(`org.col.${c}`)}</th>)}</tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td>{r.fullName}</td>
                        <td>{r.organizationName}</td>
                        <td>{r.industry}</td>
                        <td>{when(r.submittedAt)}</td>
                        <td><Status value={r.status} /></td>
                        <td>
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                            <button type="button" className="cz-as-btn" aria-label={`${t("org.review")}: ${r.fullName}`} onClick={() => { setNotice(""); open(r.id); }}>{t("org.review")}</button>
                            <button type="button" className="cz-as-btn" aria-label={`${t("org.adminDelete")}: ${r.fullName}`} onClick={() => remove(r)}>{t("org.adminDelete")}</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        </>
      )}
    </div>
  );
}
