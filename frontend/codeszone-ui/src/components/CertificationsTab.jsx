import React, { useEffect, useState } from "react";
import { Award, CalendarDays, CircleCheck, Code2, Copy, Layers, Printer, Search, X } from "lucide-react";
import api from "../services/api";
import PracticeCertificateSvg from "./PracticeCertificateSvg";
import { Section, StatCard } from "./assessments/AssessmentUI";
// same styles and same order as the Assessments pages
import "./assessments/Assessments.css";
import "./assessments/AssessmentPolish.css";
import "./assessments/AssessmentOverview.css";
import "./assessments/AssessmentButtons.css";
import "./CertificationsTab.css";

const date = (value) => new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const progress = (m) => Math.min(100, (m.done / m.required) * 100);

// Badge colour for each milestone state (classes come from the Assessments status badges)
const BADGE = { Earned: "live", "In progress": "scheduled", Upcoming: "" };

function Bar({ value }) {
  return <div className="cz-cf-track"><div style={{ width: `${value}%` }} /></div>;
}

export default function CertificationsTab() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [copied, setCopied] = useState(null);
  const [verifyId, setVerifyId] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    api.get("/certifications").then((res) => setData(res.data)).catch(() => setFailed(true));
  }, []);

  if (failed) return <div className="cz-glass-panel">Could not load certifications. Check that the backend has restarted.</div>;
  if (!data) return <div className="cz-glass-panel">Loading certifications…</div>;

  const earned = new Map(data.certificates.map((c) => [c.code, c]));
  const next = data.milestones.find((m) => !m.language && !earned.has(m.code));

  const copy = async (id) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(id);
    } catch {
      setCopied(null); // clipboard blocked: the ID stays visible to select by hand
    }
  };

  const verify = async (e) => {
    e.preventDefault();
    setResult(null);
    try {
      const res = await api.get(`/certifications/verify/${encodeURIComponent(verifyId.trim())}`);
      setResult({ ok: true, ...res.data });
    } catch (err) {
      setResult({ ok: false, message: err.response?.data?.message || "Could not check that ID." });
    }
  };

  return (
    <div className="cz-cf cz-as-stack cz-as-page">
      <div className="cz-as-head">
        <div>
          <h1 className="cz-as-title">Certifications</h1>
          <p className="cz-as-muted">Solve problems, reach milestones and share certificates that anyone can verify.</p>
        </div>
      </div>

      <div className="cz-stats-grid cz-cf-stats">
        <StatCard tone="purple" icon={<Award size={22} />} label="Certificates earned" value={data.certificates.length} hint="Ready to view and print" />
        <StatCard tone="teal" icon={<CircleCheck size={22} />} label="Problems solved" value={data.solved} hint="Unique accepted problems" />
        <StatCard tone="amber" icon={<Layers size={22} />} label="Certification levels" value={data.milestones.length} hint="Milestones you can unlock" />
      </div>

      <Section title="Your next milestone">
        {next ? (
          <>
            <div className="cz-cf-next"><span>{next.title}</span><strong>{next.done} / {next.required}</strong></div>
            <Bar value={progress(next)} />
            <p className="cz-as-muted">{next.required - next.done} more problems to go</p>
          </>
        ) : <p className="cz-as-muted">You have reached every coder milestone.</p>}
      </Section>

      <Section title="Certification milestones">
        <p className="cz-as-muted">Solve different problems to unlock certificates. Solving the same one again does not count twice.</p>
        <div className="cz-as-cards">
          {data.milestones.map((m) => {
            const cert = earned.get(m.code);
            const state = cert ? "Earned" : m.done > 0 && (m.language || m.code === next?.code) ? "In progress" : "Upcoming";
            return (
              <article key={m.code} className={`cz-as-card cz-cf-card ${m.level.toLowerCase()}`}>
                <div className="cz-as-head">
                  <h3>{m.title}</h3>
                  <span className={`cz-as-badge ${BADGE[state]}`}>{state}</span>
                </div>
                <div className="cz-cf-level"><Award size={22} aria-hidden="true" /> {m.level}</div>
                <p className="cz-as-muted">Solve {m.required} unique {m.language ? `${m.language} ` : ""}problems.</p>
                <Bar value={cert ? 100 : progress(m)} />
                <p className="cz-as-muted">{cert ? `Earned on ${date(cert.issuedAt)}` : `${m.done} of ${m.required} completed`}</p>
              </article>
            );
          })}
        </div>
      </Section>

      <Section title="My certificates">
        {data.certificates.length === 0 && <p className="cz-as-muted">No certificates yet. Reach your first milestone to get one.</p>}
        <div className="cz-as-cards">
          {data.certificates.map((c) => (
            <article className={`cz-as-card cz-cf-card ${c.level.toLowerCase()}`} key={c.id}>
              <div className="cz-as-head">
                <h3>{c.title}</h3>
                <span className="cz-as-badge live">Earned</span>
              </div>
              <dl className="cz-as-facts">
                <div><dt><CalendarDays size={13} aria-hidden="true" /> Issued</dt><dd>{date(c.issuedAt)}</dd></div>
                <div><dt><Code2 size={13} aria-hidden="true" /> Problems</dt><dd>{c.problems}</dd></div>
                <div className="cz-cf-wide"><dt>Certificate ID</dt><dd><code>{c.id}</code></dd></div>
              </dl>
              <div className="cz-cf-buttons">
                <button type="button" className="cz-as-btn" onClick={() => copy(c.id)}><Copy size={14} /> {copied === c.id ? "Copied" : "Copy ID"}</button>
                <button type="button" className="cz-as-btn primary" onClick={() => setViewing(c)}>View Certificate</button>
              </div>
            </article>
          ))}
        </div>
      </Section>

      <Section title="Verify a certificate">
        <p className="cz-as-muted">Enter a certificate ID to check that it is genuine.</p>
        <form className="cz-cf-verify" onSubmit={verify}>
          <input value={verifyId} onChange={(e) => setVerifyId(e.target.value)} placeholder="Certificate ID" aria-label="Certificate ID" required />
          <button type="submit" className="cz-as-btn primary"><Search size={14} /> Verify</button>
        </form>
        {result && (
          <p role="status" className={result.ok ? "cz-cf-ok" : "cz-cf-bad"}>
            {result.ok ? `Genuine: ${result.title}, issued to ${result.name} on ${date(result.issuedAt)}.` : result.message}
          </p>
        )}
      </Section>

      {viewing && (
        <div className="cz-cf-overlay" role="dialog" aria-modal="true" aria-label="Certificate">
          <div className="cz-cf-actions">
            <button type="button" onClick={() => window.print()}><Printer size={15} /> Print or save as PDF</button>
            <button type="button" onClick={() => setViewing(null)}><X size={15} /> Close</button>
          </div>
          <div className="cz-cf-paper">
            <PracticeCertificateSvg
              name={data.name}
              title={viewing.title}
              level={viewing.level}
              language={viewing.language}
              problems={viewing.problems}
              issuedAt={viewing.issuedAt}
              id={viewing.id}
            />
          </div>
          <style>{"@page { size: A4 landscape; margin: 0; }"}</style>
        </div>
      )}
    </div>
  );
}
