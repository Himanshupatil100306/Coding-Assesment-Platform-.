import React, { useCallback, useEffect, useState } from "react";
import { Award, Ban, Code2, FileCheck2 } from "lucide-react";
import api from "../services/api";
import { ErrorState, LoadingSkeleton, Section, StatCard } from "./assessments/AssessmentUI";
import "./assessments/Assessments.css";
import "./assessments/Organizer.css";
import "./assessments/AssessmentPolish.css";
import "./assessments/AssessmentOverview.css";
import "./assessments/AssessmentButtons.css";

const BASE = "/admin/certifications";
const date = (value) => new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const emptyForm = { id: null, title: "", level: "BRONZE", required: 5, language: "", active: true };
const row = { display: "flex", gap: 8, flexWrap: "wrap" };

export default function AdminCertifications() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [type, setType] = useState("milestone"); // milestone | language
  const [form, setForm] = useState(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.get(BASE)
      .then((res) => { setData(res.data); setFailed(false); })
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => { load(); }, [load]);

  if (failed) return <ErrorState onRetry={load} />;
  if (!data) return <LoadingSkeleton />;

  const isLanguage = type === "language";
  const rules = data.rules.filter((r) => Boolean(r.language) === isLanguage);
  const query = search.trim().toLowerCase();
  const certificates = data.certificates.filter((c) =>
    `${c.name} ${c.email} ${c.title} ${c.id}`.toLowerCase().includes(query));

  const run = async (request) => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await request();
      setNotice(res.data.message);
      setForm(null);
      load();
    } catch (err) {
      setError(err.response?.data?.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const save = (e) => {
    e.preventDefault();
    const body = { ...form, required: Number(form.required) };
    run(() => (form.id ? api.put(`${BASE}/rules/${form.id}`, body) : api.post(`${BASE}/rules`, body)));
  };

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const add = () => {
    setError("");
    setNotice("");
    setForm({ ...emptyForm, language: isLanguage ? data.languages[0] : "" });
  };

  const toggle = (r) => run(() => api.put(`${BASE}/rules/${r.id}`, { ...r, active: !r.active }));

  const remove = (r) => {
    if (window.confirm(`Delete "${r.title}"?`)) run(() => api.delete(`${BASE}/rules/${r.id}`));
  };

  const revoke = (c) => {
    const word = c.revoked ? "Restore" : "Revoke";
    if (window.confirm(`${word} "${c.title}" of ${c.name}?`)) {
      run(() => api.put(`${BASE}/issued/${c.id}/revoked?value=${!c.revoked}`));
    }
  };

  const revokedCount = data.certificates.filter((c) => c.revoked).length;

  return (
    <div className="cz-as-stack cz-as-page">
      <div>
        <h1 className="cz-as-title">Certification Management</h1>
        <p className="cz-as-muted">Set what users must solve to earn each certificate.</p>
      </div>

      <div className="cz-stats-grid">
        <StatCard tone="purple" icon={<Award size={22} />} label="Milestone certifications" value={data.rules.filter((r) => !r.language).length} />
        <StatCard tone="teal" icon={<Code2 size={22} />} label="Language certifications" value={data.rules.filter((r) => r.language).length} />
        <StatCard tone="amber" icon={<FileCheck2 size={22} />} label="Certificates issued" value={data.certificates.length - revokedCount} />
        <StatCard tone="blue" icon={<Ban size={22} />} label="Revoked" value={revokedCount} />
      </div>

      {error && <p className="cz-org-error" role="alert">{error}</p>}
      {notice && <p className="cz-as-muted" role="status">{notice}</p>}

      <div className="cz-as-filters">
        {[["milestone", "Milestone wise"], ["language", "Language wise"]].map(([key, label]) => (
          <button key={key} type="button" className={`cz-as-btn ${type === key ? "primary" : ""}`} aria-pressed={type === key}
            onClick={() => { setType(key); setForm(null); }}>
            {label}
          </button>
        ))}
      </div>

      {form && (
        <Section title={form.id ? "Edit certification" : `Add ${isLanguage ? "language" : "milestone"} certification`}>
          <form onSubmit={save} className="cz-as-stack">
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
              {isLanguage && (
                <label className="cz-org-field">
                  Language
                  <select className="cz-org-input" value={form.language} onChange={set("language")} disabled={Boolean(form.id)}>
                    {data.languages.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </label>
              )}
              <label className="cz-org-field">
                Level
                <select className="cz-org-input" value={form.level} onChange={set("level")} disabled={Boolean(form.id)}>
                  {data.levels.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              </label>
              <label className="cz-org-field">
                Title on certificate
                <input className="cz-org-input" value={form.title} onChange={set("title")} maxLength={80} required
                  placeholder={isLanguage ? "Java Silver" : "Silver Coder"} />
              </label>
              <label className="cz-org-field">
                Problems required
                <input className="cz-org-input" type="number" min={1} max={10000} value={form.required} onChange={set("required")} required />
              </label>
            </div>
            <div style={row}>
              <button type="submit" className="cz-as-btn primary" disabled={busy}>Save</button>
              <button type="button" className="cz-as-btn" onClick={() => setForm(null)}>Cancel</button>
            </div>
          </form>
        </Section>
      )}

      <Section title={isLanguage ? "Language certifications" : "Milestone certifications"}
        action={<button type="button" className="cz-as-btn primary" onClick={add}>Add certification</button>}>
        {!rules.length ? <p className="cz-as-muted">No certifications yet.</p> : (
          <div className="cz-as-scroll">
            <table className="cz-as-table">
              <thead>
                <tr>
                  {["Title", ...(isLanguage ? ["Language"] : []), "Level", "Problems", "Issued", "Status", "Actions"].map((h) => <th key={h} scope="col">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.title}</strong></td>
                    {isLanguage && <td>{r.language}</td>}
                    <td>{r.level}</td>
                    <td>{r.required}</td>
                    <td>{r.issued}</td>
                    <td><span className={`cz-as-badge ${r.active ? "live" : "cancelled"}`}>{r.active ? "Active" : "Disabled"}</span></td>
                    <td>
                      <div style={row}>
                        <button type="button" className="cz-as-btn" disabled={busy} onClick={() => { setError(""); setNotice(""); setForm({ ...r }); }}>Edit</button>
                        <button type="button" className="cz-as-btn" disabled={busy} onClick={() => toggle(r)}>{r.active ? "Disable" : "Enable"}</button>
                        <button type="button" className="cz-as-btn" disabled={busy || r.issued > 0}
                          title={r.issued > 0 ? "Already issued: disable it instead" : undefined} onClick={() => remove(r)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Issued certificates" action={
        <input className="cz-org-input" style={{ width: "auto" }} value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, email or ID" aria-label="Search certificates" />
      }>
        {!certificates.length ? <p className="cz-as-muted">No certificates found.</p> : (
          <div className="cz-as-scroll">
            <table className="cz-as-table">
              <thead>
                <tr>{["User", "Certificate", "Issued", "Status", "Action"].map((h) => <th key={h} scope="col">{h}</th>)}</tr>
              </thead>
              <tbody>
                {certificates.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.name}</strong><div className="cz-as-muted">{c.email}</div></td>
                    <td>{c.title}<div className="cz-as-muted">{c.id}</div></td>
                    <td>{date(c.issuedAt)}</td>
                    <td><span className={`cz-as-badge ${c.revoked ? "cancelled" : "live"}`}>{c.revoked ? "Revoked" : "Valid"}</span></td>
                    <td><button type="button" className="cz-as-btn" disabled={busy} onClick={() => revoke(c)}>{c.revoked ? "Restore" : "Revoke"}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}
