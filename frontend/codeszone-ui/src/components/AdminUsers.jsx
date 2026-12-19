import React, { useCallback, useEffect, useRef, useState } from "react";
import { Activity, Ban, Download, UserPlus, Users as UsersIcon } from "lucide-react";
import api from "../services/api";
import { ErrorState, LoadingSkeleton, Section, StatCard } from "./assessments/AssessmentUI";
import "./assessments/Assessments.css";
import "./assessments/Organizer.css";
import "./assessments/AssessmentPolish.css";
import "./assessments/AssessmentOverview.css";
import "./assessments/AssessmentButtons.css";

const BASE = "/admin/user-insights";
const WEEK = 7 * 24 * 60 * 60 * 1000;

const date = (value) => (value ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "-");
const recent = (value) => Boolean(value) && Date.now() - new Date(value).getTime() <= WEEK;
const time = (value) => (value ? new Date(value).getTime() : 0);
const rate = (u) => (u.submissions ? Math.round((u.accepted / u.submissions) * 100) : 0);

const SORTS = {
  newest: ["Newest first", (a, b) => time(b.joinedAt) - time(a.joinedAt)],
  name: ["Name A-Z", (a, b) => a.name.localeCompare(b.name)],
  solved: ["Most solved", (a, b) => b.solved - a.solved],
  active: ["Recently active", (a, b) => time(b.lastActive) - time(a.lastActive)]
};

// Quotes each value, and stops spreadsheet apps from treating a value as a formula
const cell = (value) => {
  const text = String(value ?? "");
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

function exportCsv(rows) {
  const header = ["Name", "Email", "Role", "Status", "Joined", "Solved", "Submissions", "Accepted %", "Certificates", "Last active"];
  const lines = rows.map((u) => [u.name, u.email, u.role, u.active ? "Active" : "Blocked", date(u.joinedAt),
    u.solved, u.submissions, rate(u), u.certificates, date(u.lastActive)]);
  const csv = [header, ...lines].map((line) => line.map(cell).join(",")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" }));
  link.download = "codezone-users.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function UserDialog({ user, onClose }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const facts = [
    ["Joined", date(user.joinedAt)],
    ["Last active", date(user.lastActive)],
    ["Problems solved", user.solved],
    ["Submissions", user.submissions],
    ["Accepted", `${rate(user)}%`],
    ["Certificates", user.certificates]
  ];

  return (
    <dialog ref={ref} className="cz-as-dialog" style={{ width: "min(620px, calc(100% - 32px))" }} aria-label={user.name} onClose={onClose}>
      <div className="cz-as-head">
        <div>
          <h2>{user.name}</h2>
          <p className="cz-as-muted">{user.email}</p>
        </div>
        <span className={`cz-as-badge ${user.active ? "live" : "cancelled"}`}>{user.active ? "Active" : "Blocked"}</span>
      </div>

      <dl className="cz-as-facts">
        {facts.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>

      <h3>Languages used</h3>
      <p className="cz-as-muted">
        {Object.entries(user.languages).map(([language, n]) => `${language}: ${n}`).join(" · ") || "No submissions yet."}
      </p>

      <h3>Recent submissions</h3>
      {!user.recent.length ? <p className="cz-as-muted">No submissions yet.</p> : (
        <ul className="cz-as-activity">
          {user.recent.map((s) => (
            <li key={s.id}>
              <span>{s.problem}</span>
              <span className="cz-as-muted">{s.language} · {s.status.replaceAll("_", " ")} · {date(s.submittedAt)}</span>
            </li>
          ))}
        </ul>
      )}

      <h3>Certificates</h3>
      {!user.certificateList.length ? <p className="cz-as-muted">None yet.</p> : (
        <ul className="cz-as-activity">
          {user.certificateList.map((c) => (
            <li key={c.id}>
              <span>{c.title}{c.revoked ? " (revoked)" : ""}</span>
              <span className="cz-as-muted">{date(c.issuedAt)}</span>
            </li>
          ))}
        </ul>
      )}

      <button type="button" className="cz-as-btn" onClick={() => ref.current.close()}>Close</button>
    </dialog>
  );
}

export default function AdminUsers({ onChanged }) {
  const [users, setUsers] = useState(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("newest");
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.get(BASE)
      .then((res) => { setUsers(res.data); setFailed(false); })
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => { load(); }, [load]);

  if (failed) return <ErrorState onRetry={load} />;
  if (!users) return <LoadingSkeleton />;

  const query = search.trim().toLowerCase();
  const matches = {
    all: () => true,
    active: (u) => u.active,
    blocked: (u) => !u.active,
    admins: (u) => u.role === "ADMIN",
    idle: (u) => u.submissions === 0
  };
  const shown = users
    .filter((u) => matches[status](u) && `${u.name} ${u.email}`.toLowerCase().includes(query))
    .sort(SORTS[sort][1]);

  const open = (id) => {
    setError("");
    api.get(`${BASE}/${id}`)
      .then((res) => setSelected(res.data))
      .catch((err) => setError(err.response?.data?.message || "Could not load this user."));
  };

  const toggle = async (u) => {
    if (!window.confirm(`${u.active ? "Block" : "Unblock"} ${u.name}?`)) return;
    setError("");
    setBusy(true);
    try {
      await api.put(`/admin/users/${u.id}/toggle-status`);
      load();
      onChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Could not change this user.");
    } finally {
      setBusy(false);
    }
  };

  const top = users.filter((u) => u.solved > 0).sort(SORTS.solved[1]).slice(0, 5);
  const newest = [...users].sort(SORTS.newest[1]).slice(0, 5);

  return (
    <div className="cz-as-stack cz-as-page">
      <div className="cz-stats-grid">
        <StatCard tone="purple" icon={<UsersIcon size={22} />} label="Total users" value={users.length} hint="Registered accounts" />
        <StatCard tone="teal" icon={<UserPlus size={22} />} label="New this week" value={users.filter((u) => recent(u.joinedAt)).length} hint="Joined in the last 7 days" />
        <StatCard tone="amber" icon={<Activity size={22} />} label="Coding this week" value={users.filter((u) => recent(u.lastActive)).length} hint="Submitted in the last 7 days" />
        <StatCard tone="blue" icon={<Ban size={22} />} label="Blocked" value={users.filter((u) => !u.active).length} hint="Access suspended" />
      </div>

      {error && <p className="cz-org-error" role="alert">{error}</p>}

      <Section title={`Manage users (${shown.length})`} action={
        <button type="button" className="cz-as-btn" disabled={!shown.length} onClick={() => exportCsv(shown)}>
          <Download size={14} /> Export CSV
        </button>
      }>
        <div className="cz-as-filters" style={{ margin: "12px 0" }}>
          <input className="cz-org-input" style={{ flex: "1 1 240px", width: "auto" }} value={search}
            onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or email" aria-label="Search users" />
          <select className="cz-org-input" style={{ width: "auto" }} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter users">
            <option value="all">All users</option>
            <option value="active">Active</option>
            <option value="blocked">Blocked</option>
            <option value="admins">Admins</option>
            <option value="idle">No submissions yet</option>
          </select>
          <select className="cz-org-input" style={{ width: "auto" }} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort users">
            {Object.entries(SORTS).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>

        {!shown.length ? <p className="cz-as-muted">No users match.</p> : (
          <div className="cz-as-scroll">
            <table className="cz-as-table">
              <thead>
                <tr>
                  {["User", "Role", "Status", "Joined", "Solved", "Accepted", "Certificates", "Last active", "Actions"].map((h) => <th key={h} scope="col">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {shown.map((u) => (
                  <tr key={u.id}>
                    <td><strong>{u.name}</strong><div className="cz-as-muted">{u.email}</div></td>
                    <td>{u.role}</td>
                    <td><span className={`cz-as-badge ${u.active ? "live" : "cancelled"}`}>{u.active ? "Active" : "Blocked"}</span></td>
                    <td>{date(u.joinedAt)}</td>
                    <td>{u.solved}</td>
                    <td>{u.submissions ? `${rate(u)}%` : "-"}</td>
                    <td>{u.certificates}</td>
                    <td>{date(u.lastActive)}</td>
                    <td>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button type="button" className="cz-as-btn" onClick={() => open(u.id)}>View</button>
                        {u.role !== "ADMIN" && (
                          <button type="button" className="cz-as-btn" disabled={busy} onClick={() => toggle(u)}>{u.active ? "Block" : "Unblock"}</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <div className="cz-as-columns">
        <Section title="Top solvers">
          {!top.length ? <p className="cz-as-muted">No problems solved yet.</p> : (
            <ul className="cz-as-activity">
              {top.map((u) => (
                <li key={u.id}><span>{u.name}</span><span className="cz-as-muted">{u.solved} solved · {u.certificates} certificates</span></li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Newest members">
          <ul className="cz-as-activity">
            {newest.map((u) => (
              <li key={u.id}><span>{u.name}</span><span className="cz-as-muted">Joined {date(u.joinedAt)}</span></li>
            ))}
          </ul>
        </Section>
      </div>

      {selected && <UserDialog key={selected.id} user={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
