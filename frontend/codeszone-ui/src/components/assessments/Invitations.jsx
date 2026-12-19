import React, { useCallback, useEffect, useState } from "react";
import { Mail, MailCheck, RefreshCw } from "lucide-react";
import useLanguage from "../../i18n/useLanguage";
import api from "../../services/api";
import { zoneOptions } from "../../services/timeZones";
import { ErrorState, LoadingSkeleton } from "./AssessmentUI";
import ExamReview from "./ExamReview";
import "./Organizer.css";
import "./Invitations.css";

const formatDate = (value) => (value ? new Date(value).toLocaleString() : "-");

function Reschedule({ id, onDone, onError }) {
  const { t } = useLanguage();
  const [v, setV] = useState(null);

  useEffect(() => {
    api.get(`/assessments/${id}`).then((r) => setV({
      examDate: r.data.examDate, startTime: r.data.startTime.slice(0, 5), endTime: r.data.endTime.slice(0, 5), timeZone: r.data.timeZone,
    })).catch(onError);
  }, [id, onError]);

  if (!v) return null;
  const save = async () => {
    if (!window.confirm(t("inv.confirmReschedule"))) return;
    try {
      await api.post(`/assessments/${id}/reschedule`, v);
      onDone();
    } catch (err) {
      onError(err);
    }
  };
  return (
    <fieldset className="cz-glass-panel cz-org-group">
      <legend>{t("inv.reschedule")}</legend>
      <div className="cz-org-grid">
        {[["examDate", "date"], ["startTime", "time"], ["endTime", "time"], ["timeZone", "zone"]].map(([name, type]) => (
          <label className="cz-org-field" key={name}>
            {t(`af.f.${name}`)}
            {type === "zone" ? (
              <select className="cz-org-input" value={v[name]} onChange={(e) => setV({ ...v, [name]: e.target.value })}>
                {zoneOptions(v[name]).map((z) => <option key={z} value={z}>{z}</option>)}
              </select>
            ) : (
              <input className="cz-org-input" type={type} value={v[name]} onChange={(e) => setV({ ...v, [name]: e.target.value })} />
            )}
          </label>
        ))}
      </div>
      <button type="button" className="cz-as-btn primary" onClick={save}>{t("inv.saveSchedule")}</button>
    </fieldset>
  );
}

export default function Invitations() {
  const { t } = useLanguage();
  const [list, setList] = useState(null);
  const [listError, setListError] = useState(false);
  const [selected, setSelected] = useState("");
  const [tracking, setTracking] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const fail = useCallback((err) => setMessage(err.response?.data?.message || t("org.failed")), [t]);

  const loadList = useCallback(() => {
    api.get("/assessments/overview")
      .then((r) => { setList(r.data.assessments.filter((a) => a.status !== "DRAFT")); setListError(false); })
      .catch(() => setListError(true));
  }, []);

  const loadTracking = useCallback(() => {
    if (!selected) return;
    api.get(`/assessments/${selected}/invitations`).then((r) => setTracking({ ...r.data, id: selected })).catch(fail);
  }, [selected, fail]);

  useEffect(() => { loadList(); }, [loadList]);
  useEffect(() => { loadTracking(); }, [loadTracking]);

  const run = async (action) => {
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const act = (invitation, action) => {
    if (!window.confirm(t(`inv.confirm.${action}`, { email: invitation.email }))) return;
    run(async () => {
      await api.post(`/assessments/${selected}/invitations/${invitation.id}/${action}`);
      loadTracking();
    });
  };

  if (listError) return <ErrorState onRetry={loadList} />;
  if (!list) return <LoadingSkeleton />;

  const current = list.find((a) => a.id === selected);
  const open = current && ["SCHEDULED", "LIVE"].includes(current.status);
  const shown = tracking?.id === selected ? tracking : null;

  return (
    <div className="cz-as-stack">
      <div className="cz-glass-panel cz-inv-toolbar">
        <label className="cz-org-field cz-inv-select">
          {t("inv.choose")}
          <select className="cz-org-input" value={selected} onChange={(e) => { setSelected(e.target.value); setMessage(""); }}>
            <option value="">{t("org.choose")}</option>
            {list.map((a) => <option key={a.id} value={a.id}>{a.title} ({a.id}, {t(`assess.status.${a.status}`)})</option>)}
          </select>
        </label>
        <div className="cz-as-filters cz-inv-actions">
          {selected && <button type="button" className="cz-as-btn" onClick={loadTracking}><RefreshCw size={15} aria-hidden="true" /> {t("inv.refresh")}</button>}
          <button type="button" className="cz-as-btn primary" disabled={busy}
            onClick={() => run(async () => setMessage(t("inv.testSent", { email: (await api.post("/assessments/test-email")).data.sentTo })))}>
            <Mail size={15} aria-hidden="true" /> {t("inv.test")}
          </button>
        </div>
      </div>
      {!selected && list.length > 0 && (
        <div className="cz-glass-panel cz-inv-empty">
          <MailCheck size={36} aria-hidden="true" />
          <p className="cz-as-muted">{t("inv.choose")}</p>
        </div>
      )}
      {!list.length && <p className="cz-as-muted">{t("inv.none")}</p>}
      {message && <p className="cz-as-muted" role="alert">{message}</p>}
      {current?.status === "SCHEDULED" && (
        <Reschedule key={selected} id={selected} onError={fail}
          onDone={() => { setMessage(t("inv.rescheduled")); loadList(); loadTracking(); }} />
      )}
      {shown && !shown.mailConfigured && <p className="cz-org-error">{t("inv.noMail")}</p>}
      {shown && !shown.invitations.length && <p className="cz-as-muted">{t("inv.empty")}</p>}
      {selected && <ExamReview key={`review-${selected}`} id={selected} />}
      {shown?.invitations.length > 0 && (
        <div className="cz-glass-panel cz-inv-list">
          <ul className="cz-org-docs">
            {shown.invitations.map((i) => (
              <li key={i.id}>
                <span className="cz-inv-avatar" aria-hidden="true">{i.email.charAt(0).toUpperCase()}</span>
                <div className="cz-inv-main">
                  <strong>{i.email}</strong> <span className={`cz-org-status cz-inv-${String(i.status).toLowerCase()}`}>{t(`inv.status.${i.status}`)}</span>
                  <div className="cz-as-muted">{t("inv.sent")}: {formatDate(i.sentAt)}</div>
                  <details>
                    <summary>{t("inv.history")} ({i.emails.length})</summary>
                    <ul>
                      {i.emails.map((e) => (
                        <li key={e.id}>
                          {t(`inv.type.${e.type}`)}: {t(`inv.status.${e.status}`)}, {formatDate(e.sentAt || e.scheduledFor)}
                          {e.deliveryStatus ? `, ${t("inv.accepted")}` : ""}
                          {e.failureReason ? `, ${e.failureReason}` : ""}
                        </li>
                      ))}
                    </ul>
                  </details>
                </div>
                {open && (
                  <span className="cz-as-filters">
                    <button type="button" className="cz-as-btn" disabled={busy} onClick={() => act(i, "resend")}>{t("inv.resend")}</button>
                    {i.status !== "REVOKED" && <button type="button" className="cz-as-btn" disabled={busy} onClick={() => act(i, "revoke")}>{t("inv.revoke")}</button>}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
