import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import { errorMessage } from "../services/competitionUtils";
import "../pages/Competitions.css";

const DEGREES = ["B.Tech", "B.E.", "BCA", "B.Sc", "B.Com", "BBA", "M.Tech", "MCA", "M.Sc", "MBA", "Diploma", "Ph.D"];

function storedUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null") || {};
  } catch {
    return {};
  }
}

/**
 * The form every participant fills in before joining a competition:
 * name, college name, degree being pursued, Gmail and a username (shown on the leaderboard),
 * plus accepting the exam rules. Nothing is joined until the server accepts this form.
 */
export default function CompetitionRegistrationForm({ competition, onClose, onJoined }) {
  const { t } = useLanguage();
  const user = storedUser();

  const [form, setForm] = useState({
    fullName: user.name || "",
    collegeName: "",
    degree: "",
    email: /@gmail\.com$/i.test(user.email || "") ? user.email : "",
    username: ""
  });
  const [accept, setAccept] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!accept) {
      setError(t("comp.err.RULES_NOT_ACCEPTED"));
      return;
    }
    setBusy(true);
    try {
      await api.post(`/competitions/${competition.id}/join`, { ...form, acceptRules: true });
      onJoined();
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cz-comp-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="cz-comp-modal" role="dialog" aria-modal="true" aria-label={t("comp.formTitle")}>
        <div className="cz-comp-modal-head">
          <div>
            <h2 style={{ margin: 0 }}>{t("comp.formTitle")}</h2>
            <p className="cz-comp-sub">{t("comp.formSubtitle", { name: competition.name })}</p>
          </div>
          <button type="button" className="cz-comp-btn ghost small" onClick={onClose} disabled={busy} aria-label={t("acomp.cancel")}>
            <X size={14} />
          </button>
        </div>

        {error && <div className="cz-comp-notice error">❌ {error}</div>}

        <form className="cz-comp-form" onSubmit={submit}>
          <div className="cz-comp-two">
            <div>
              <label className="cz-comp-label">{t("comp.fieldFullName")}</label>
              <input className="cz-comp-field" value={form.fullName} onChange={set("fullName")} maxLength={100} required />
            </div>
            <div>
              <label className="cz-comp-label">{t("comp.fieldUsername")}</label>
              <input className="cz-comp-field" value={form.username} onChange={set("username")} maxLength={20} required />
              <span className="cz-comp-subtext">{t("comp.hintUsername")}</span>
            </div>
          </div>

          <div>
            <label className="cz-comp-label">{t("comp.fieldCollege")}</label>
            <input className="cz-comp-field" value={form.collegeName} onChange={set("collegeName")} maxLength={150} required />
          </div>

          <div className="cz-comp-two">
            <div>
              <label className="cz-comp-label">{t("comp.fieldDegree")}</label>
              <input className="cz-comp-field" list="cz-degree-list" value={form.degree} onChange={set("degree")} maxLength={100} required />
              <datalist id="cz-degree-list">
                {DEGREES.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="cz-comp-label">{t("comp.fieldEmail")}</label>
              <input type="email" className="cz-comp-field" value={form.email} onChange={set("email")} maxLength={120} placeholder="name@gmail.com" required />
            </div>
          </div>

          <div className="cz-comp-rules">
            <b>{t("comp.rulesTitle")}</b>
            <ul>
              <li>{t("comp.rule1", { minutes: competition.durationMinutes })}</li>
              <li>{t("comp.rule2")}</li>
              <li>{t("comp.rule3", { max: 3 })}</li>
              <li>{t("comp.rule4", { pass: competition.passScore })}</li>
            </ul>
            <label className="cz-comp-check">
              <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
              <span>{t("comp.acceptRules")}</span>
            </label>
          </div>

          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            <button type="submit" className="cz-comp-btn green" disabled={busy}>
              {busy ? t("comp.joining") : t("comp.registerJoin")}
            </button>
            <button type="button" className="cz-comp-btn ghost" onClick={onClose} disabled={busy}>
              {t("acomp.cancel")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
