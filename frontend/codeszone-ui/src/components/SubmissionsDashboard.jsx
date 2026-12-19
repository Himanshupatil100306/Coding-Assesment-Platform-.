import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Send, CheckCircle2, XCircle, Zap, Download, Eye, Search, Flame } from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import "./SubmissionsDashboard.css";

// Every number on this page is calculated from the logged-in user's real practice submissions.
const REFRESH_MS = 5000;
const PAGE_SIZE = 10;
const HEATMAP_WEEKS = 26;
const VERDICT_COLORS = {
  ACCEPTED: "#10b981",
  WRONG_ANSWER: "#ef4444",
  COMPILATION_ERROR: "#f59e0b",
  RUNTIME_ERROR: "#8b5cf6",
  TIME_LIMIT_EXCEEDED: "#0ea5e9",
  MEMORY_LIMIT_EXCEEDED: "#ec4899"
};

const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

// the last n calendar days, oldest first, ending today
function lastDays(n) {
  const today = new Date();
  return Array.from({ length: n }, (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - (n - 1 - i)));
}

const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

const csvCell = (value) => {
  let text = String(value ?? "");
  if (/^[=+\-@]/.test(text)) text = `'${text}`; // spreadsheets must not run it as a formula
  return `"${text.replace(/"/g, '""')}"`;
};

export default function SubmissionsDashboard() {
  const navigate = useNavigate();
  const { te } = useLanguage();
  const [rows, setRows] = useState(null); // null = not loaded yet
  const [failed, setFailed] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [range, setRange] = useState(30);
  const [search, setSearch] = useState("");
  const [verdict, setVerdict] = useState("ALL");
  const [page, setPage] = useState(1);
  const [showDetails, setShowDetails] = useState(false);
  const [viewing, setViewing] = useState(null); // { row, code, error }

  // live: reload every few seconds while this page is visible, and as soon as the tab is shown again
  useEffect(() => {
    let active = true;
    let loading = false;
    const load = async () => {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const res = await api.get("/dashboard/my-submissions");
        if (active) {
          setRows(res.data);
          setFailed(false);
          setUpdatedAt(new Date());
        }
      } catch {
        if (active) setFailed(true);
      } finally {
        loading = false;
      }
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    document.addEventListener("visibilitychange", load);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);

  if (!rows) {
    return (
      <div className="czs">
        <div className="czs-card">
          {failed ? "Could not load submissions. Check that the backend is running. Retrying..." : "Loading submissions..."}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------- numbers
  const total = rows.length;
  const accepted = rows.filter((r) => r.status === "ACCEPTED").length;
  const wrong = rows.filter((r) => r.status === "WRONG_ANSWER").length;

  const perDay = {};
  for (const r of rows) {
    const key = dayKey(new Date(r.submittedAt));
    perDay[key] = (perDay[key] || 0) + 1;
  }

  const weekStart = lastDays(7)[0];
  const thisWeek = rows.filter((r) => new Date(r.submittedAt) >= weekStart);
  const olderRows = rows.filter((r) => new Date(r.submittedAt) < weekStart);
  const rateChange = olderRows.length
    ? percent(accepted, total) - percent(olderRows.filter((r) => r.status === "ACCEPTED").length, olderRows.length)
    : null;

  const stats = [
    { tone: "blue", icon: <Send size={22} />, value: total, label: "Total Submissions", note: `+${thisWeek.length} in 7 days` },
    { tone: "green", icon: <CheckCircle2 size={22} />, value: accepted, label: "Accepted", note: `+${thisWeek.filter((r) => r.status === "ACCEPTED").length} in 7 days` },
    { tone: "red", icon: <XCircle size={22} />, value: wrong, label: "Wrong Answers", note: `+${thisWeek.filter((r) => r.status === "WRONG_ANSWER").length} in 7 days` },
    {
      tone: "purple", icon: <Zap size={22} />, value: `${percent(accepted, total)}%`, label: "Success Rate",
      note: rateChange === null ? "all time" : `${rateChange >= 0 ? "+" : ""}${rateChange} pts in 7 days`
    }
  ];

  // small line in each stat card: the daily count of that kind over the last 14 days
  const sparkline = (tone) => {
    const days = lastDays(14).map(dayKey);
    const values = days.map((key) => {
      const ofDay = rows.filter((r) => dayKey(new Date(r.submittedAt)) === key);
      if (tone === "green") return ofDay.filter((r) => r.status === "ACCEPTED").length;
      if (tone === "red") return ofDay.filter((r) => r.status === "WRONG_ANSWER").length;
      if (tone === "purple") return percent(ofDay.filter((r) => r.status === "ACCEPTED").length, ofDay.length);
      return ofDay.length;
    });
    const max = Math.max(1, ...values);
    return values.map((v, i) => `${(i / 13) * 100},${28 - (v / max) * 24}`).join(" ");
  };

  const chartDays = lastDays(range).map((d) => ({ date: d, count: perDay[dayKey(d)] || 0 }));
  const chartMax = Math.max(1, ...chartDays.map((d) => d.count));

  const verdictCounts = {};
  const languageCounts = {};
  for (const r of rows) {
    verdictCounts[r.status] = (verdictCounts[r.status] || 0) + 1;
    languageCounts[r.language] = (languageCounts[r.language] || 0) + 1;
  }
  const verdicts = Object.entries(verdictCounts).sort((a, b) => b[1] - a[1]);
  let angle = 0;
  const slices = verdicts.map(([status, count]) => {
    const from = angle;
    angle += (count / total) * 360;
    return `${VERDICT_COLORS[status] || "#64748b"} ${from}deg ${angle}deg`;
  });
  const donut = slices.length ? `conic-gradient(${slices.join(", ")})` : "var(--czs-track)";
  const languages = Object.entries(languageCounts).sort((a, b) => b[1] - a[1]);

  // coding activity: whole weeks (Sunday first), the last column is the current week
  const heatDays = lastDays((HEATMAP_WEEKS - 1) * 7 + new Date().getDay() + 1);
  const heatLevel = (count) => (count === 0 ? 0 : count < 3 ? 1 : count < 6 ? 2 : count < 10 ? 3 : 4);
  const activeDays = heatDays.filter((d) => perDay[dayKey(d)]);

  // current streak: days in a row up to today (or up to yesterday, if nothing was submitted yet today)
  const recent = lastDays(366).reverse();
  let streak = 0;
  for (let i = perDay[dayKey(recent[0])] ? 0 : 1; i < recent.length && perDay[dayKey(recent[i])]; i++) streak++;

  // ---------------------------------------------------------------- history table
  const query = search.trim().toLowerCase();
  const filtered = rows.filter(
    (r) =>
      (verdict === "ALL" || r.status === verdict) &&
      (!query || `${r.problemTitle} ${r.language} ${te("status", r.status)}`.toLowerCase().includes(query))
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const shown = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const runtimeText = (r) => (r.status === "COMPILATION_ERROR" || r.executionTimeMs == null ? "-" : `${r.executionTimeMs} ms`);

  const exportCsv = () => {
    const lines = [["Problem", "Difficulty", "Language", "Verdict", "Runtime", "Submitted At"]].concat(
      filtered.map((r) => [r.problemTitle, r.difficulty, r.language, te("status", r.status), runtimeText(r), new Date(r.submittedAt).toLocaleString()])
    );
    const text = "\ufeff" + lines.map((line) => line.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "my-submissions.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const openCode = async (row) => {
    setViewing({ row, code: null, error: false });
    try {
      const res = await api.get(`/dashboard/submissions/${row.id}`);
      setViewing((v) => (v && v.row.id === row.id ? { row, code: res.data.code, error: false } : v));
    } catch {
      setViewing((v) => (v && v.row.id === row.id ? { row, code: null, error: true } : v));
    }
  };

  const verdictBadge = (status) => (
    <span className="czs-verdict" style={{ color: VERDICT_COLORS[status] || "#64748b" }}>
      {status === "ACCEPTED" ? <CheckCircle2 size={15} /> : <XCircle size={15} />} {te("status", status)}
    </span>
  );

  return (
    <div className="czs">
      <div className={`czs-live ${failed ? "off" : ""}`}>
        ● {failed ? "Connection lost, retrying..." : "Live"}
        {updatedAt && ` · updated ${updatedAt.toLocaleTimeString()}`}
      </div>

      <div className="czs-stats">
        {stats.map((s) => (
          <div key={s.label} className={`czs-stat ${s.tone}`}>
            <div className="czs-stat-icon">{s.icon}</div>
            <div>
              <div className="czs-stat-value">{s.value}</div>
              <div className="czs-muted">{s.label}</div>
            </div>
            <div className="czs-stat-note">{s.note}</div>
            <svg className="czs-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
              <polyline points={sparkline(s.tone)} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
          </div>
        ))}
      </div>

      <div className="czs-charts">
        <div className="czs-card">
          <div className="czs-head">
            <h3>📊 Submission Activity (Last {range} Days)</h3>
            <div className="czs-ranges">
              {[7, 30, 90].map((n) => (
                <button key={n} type="button" className={range === n ? "active" : ""} onClick={() => setRange(n)}>{n}D</button>
              ))}
            </div>
          </div>
          <div className="czs-chart">
            <div className="czs-axis"><span>{chartMax}</span><span>0</span></div>
            <div className="czs-bars">
              {chartDays.map((d) => (
                <div key={dayKey(d.date)} className="czs-bar-slot" title={`${d.date.toLocaleDateString()}: ${d.count} submissions`}>
                  <div className="czs-bar" style={{ height: `${(d.count / chartMax) * 100}%` }} />
                </div>
              ))}
            </div>
          </div>
          <div className="czs-chart-dates">
            <span>{chartDays[0].date.toLocaleDateString()}</span>
            <span>Today</span>
          </div>
        </div>

        <div className="czs-card">
          <div className="czs-head"><h3>Verdict Distribution</h3></div>
          <div className="czs-verdicts">
            <div className="czs-donut" style={{ background: donut }} />
            <div className="czs-legend">
              {total === 0 && <span className="czs-muted">No data yet</span>}
              {verdicts.map(([status, count]) => (
                <div key={status}>
                  <i style={{ background: VERDICT_COLORS[status] || "#64748b" }} />
                  <span>{te("status", status)}</span>
                  <b>{percent(count, total)}%</b>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="czs-card">
          <div className="czs-head"><h3>🏆 Language Stats</h3></div>
          {total === 0 && <span className="czs-muted">No data yet</span>}
          {languages.map(([language, count]) => (
            <div key={language} className="czs-lang">
              <span>{language}</span>
              <div><div style={{ width: `${percent(count, total)}%` }} /></div>
              <span>{percent(count, total)}%</span>
            </div>
          ))}
        </div>
      </div>

      <div className="czs-card">
        <div className="czs-heat-row">
          <h3><Flame size={18} color="#f97316" /> Coding Activity</h3>
          <div className="czs-heat">
            {heatDays.map((d) => {
              const count = perDay[dayKey(d)] || 0;
              return <i key={dayKey(d)} className={`l${heatLevel(count)}`} title={`${d.toLocaleDateString()}: ${count} submissions`} />;
            })}
          </div>
          <button type="button" className="czs-soft" onClick={() => setShowDetails(!showDetails)}>
            {showDetails ? "Hide Details" : "View Details →"}
          </button>
        </div>
        {showDetails && (
          <div className="czs-details">
            <p>
              <b>{activeDays.length}</b> active days in the last {HEATMAP_WEEKS} weeks · current streak: <b>{streak}</b> {streak === 1 ? "day" : "days"}
            </p>
            {activeDays.slice(-10).reverse().map((d) => (
              <div key={dayKey(d)}>
                <span>{d.toLocaleDateString()}</span>
                <span>{perDay[dayKey(d)]} submissions</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="czs-card">
        <div className="czs-head">
          <h3>Submission History ({filtered.length})</h3>
          <div className="czs-tools">
            <label className="czs-search">
              <Search size={15} />
              <input value={search} placeholder="Search submissions..." onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
            </label>
            <select value={verdict} aria-label="Filter by result" onChange={(e) => { setVerdict(e.target.value); setPage(1); }}>
              <option value="ALL">All Results</option>
              {Object.keys(VERDICT_COLORS).map((status) => (
                <option key={status} value={status}>{te("status", status)}</option>
              ))}
            </select>
            <button type="button" className="czs-primary" onClick={exportCsv} disabled={filtered.length === 0}>
              <Download size={15} /> Export
            </button>
          </div>
        </div>

        <div className="czs-table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th><th>Problem</th><th>Language</th><th>Verdict</th><th>Runtime</th><th>Submitted At</th><th>Action</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={r.id}>
                  <td>{(currentPage - 1) * PAGE_SIZE + i + 1}</td>
                  <td>
                    <button type="button" className="czs-problem" onClick={() => navigate(`/problems/${r.problemId}`)}>{r.problemTitle}</button>
                    <span className={`czs-difficulty ${r.difficulty.toLowerCase()}`}>{te("difficulty", r.difficulty)}</span>
                  </td>
                  <td>{r.language}</td>
                  <td>{verdictBadge(r.status)}</td>
                  <td>{runtimeText(r)}</td>
                  <td>{new Date(r.submittedAt).toLocaleString()}</td>
                  <td>
                    <button type="button" className="czs-soft" onClick={() => openCode(r)}><Eye size={14} /> View</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && <p className="czs-muted">{total === 0 ? "No submissions yet." : "No submissions match your search."}</p>}
        {pages > 1 && (
          <div className="czs-pages">
            <button type="button" className="czs-soft" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>← Previous</button>
            <span>Page {currentPage} of {pages}</span>
            <button type="button" className="czs-soft" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>Next →</button>
          </div>
        )}
      </div>

      {viewing && (
        <div className="czs-overlay" onClick={() => setViewing(null)}>
          <div className="czs-card czs-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="czs-head">
              <h3>{viewing.row.problemTitle} · {viewing.row.language}</h3>
              <button type="button" className="czs-soft" onClick={() => setViewing(null)}>Close</button>
            </div>
            <p>{verdictBadge(viewing.row.status)} · {runtimeText(viewing.row)} · {new Date(viewing.row.submittedAt).toLocaleString()}</p>
            <pre>{viewing.error ? "Could not load the code." : viewing.code ?? "Loading..."}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
