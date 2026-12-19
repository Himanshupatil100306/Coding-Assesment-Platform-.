import React from "react";
import { CheckCircle2, Percent, Repeat, Send } from "lucide-react";
import useLanguage from "../i18n/useLanguage";
import { ActivityPanel, DifficultyProgress } from "../pages/DashboardWidgets";
import "./AnalyticsTab.css";

const DAYS = 14;
const pretty = (value) =>
  String(value || "").toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const dayKey = (date) => date.toLocaleDateString("en-CA");
const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

function Bar({ label, value, width, color }) {
  return (
    <div className="cz-an-bar">
      <div><span>{label}</span><span>{value}</span></div>
      <div className="cz-an-track"><div style={{ width: `${width}%`, background: color }} /></div>
    </div>
  );
}

function Panel({ title, sub, children }) {
  return (
    <div className="cz-glass-panel">
      <h3>{title}</h3>
      <p className="cz-an-sub">{sub}</p>
      {children}
    </div>
  );
}

export default function AnalyticsTab({ dashData, problems }) {
  const { t, language } = useLanguage();
  const subs = dashData.submissions || [];
  const solved = new Set(dashData.solvedProblemIds || []);
  const accepted = subs.filter((s) => s.status === "ACCEPTED").length;

  // Submissions per day for the last two weeks
  const days = Array.from({ length: DAYS }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (DAYS - 1 - i));
    const mine = subs.filter((s) => s.submittedAt && dayKey(new Date(s.submittedAt)) === dayKey(date));
    return { date, total: mine.length, ok: mine.filter((s) => s.status === "ACCEPTED").length };
  });
  const maxDay = Math.max(1, ...days.map((d) => d.total));

  const statuses = {};
  subs.forEach((s) => { statuses[s.status] = (statuses[s.status] || 0) + 1; });

  const languages = Object.entries(dashData.runtimeCounts || {}).sort((a, b) => b[1] - a[1]);
  const maxRuns = Math.max(1, ...languages.map(([, n]) => n));

  const topics = {};
  problems.forEach((p) => p.topicTags?.forEach((tag) => {
    topics[tag] = topics[tag] || { done: 0, total: 0 };
    topics[tag].total += 1;
    if (solved.has(p.id)) topics[tag].done += 1;
  }));
  const topicRows = Object.entries(topics).sort(
    (a, b) => b[1].done / b[1].total - a[1].done / a[1].total || b[1].total - a[1].total);

  const attempts = {};
  subs.forEach((s) => {
    attempts[s.problemId] = attempts[s.problemId] || { title: s.problemTitle, count: 0 };
    attempts[s.problemId].count += 1;
  });
  const mostTried = Object.entries(attempts).sort((a, b) => b[1].count - a[1].count).slice(0, 5);
  const solvedTried = Object.keys(attempts).filter((id) => solved.has(Number(id)));
  const perSolve = solvedTried.length
    ? (solvedTried.reduce((sum, id) => sum + attempts[id].count, 0) / solvedTried.length).toFixed(1)
    : "—";

  const cards = [
    { icon: Percent, color: "#8b5cf6", label: "Acceptance rate", value: `${percent(accepted, subs.length)}%` },
    { icon: Send, color: "#3b82f6", label: "Total submissions", value: subs.length },
    { icon: CheckCircle2, color: "#10b981", label: "Problems solved", value: `${solved.size}/${problems.length}` },
    { icon: Repeat, color: "#f59e0b", label: "Attempts per solved problem", value: perSolve },
  ];

  const empty = <p className="cz-an-sub">No submissions yet. Solve a problem to see this.</p>;

  return (
    <div className="cz-an">
      <h2>📈 {t("home.performanceAnalytics")}</h2>

      <div className="cz-an-cards">
        {cards.map(({ icon: Icon, color, label, value }) => (
          <div className="cz-glass-panel cz-an-card" key={label} style={{ borderTop: `4px solid ${color}` }}>
            <Icon size={22} color={color} aria-hidden="true" />
            <strong>{value}</strong>
            <small>{label}</small>
          </div>
        ))}
      </div>

      <Panel title="Last 14 days" sub="Green is accepted, purple is other results">
        <div className="cz-an-chart">
          {days.map((d) => (
            <div className="cz-an-col" key={dayKey(d.date)} title={`${d.ok} accepted of ${d.total}`}>
              <span>{d.total || ""}</span>
              <div className="cz-an-stack">
                <div style={{ height: `${((d.total - d.ok) / maxDay) * 100}%`, background: "#8b5cf6" }} />
                <div style={{ height: `${(d.ok / maxDay) * 100}%`, background: "#10b981" }} />
              </div>
              <small>{d.date.toLocaleDateString(language, { day: "numeric", month: "short" })}</small>
            </div>
          ))}
        </div>
      </Panel>

      <div className="cz-an-grid">
        <DifficultyProgress dashData={dashData} problems={problems} />
        <ActivityPanel submissions={subs} />

        <Panel title="Results breakdown" sub="How your submissions ended">
          {subs.length === 0 ? empty : Object.entries(statuses).map(([status, count]) => (
            <Bar key={status} label={pretty(status)} value={`${count} (${percent(count, subs.length)}%)`}
              width={percent(count, subs.length)} color={status === "ACCEPTED" ? "#10b981" : "#f43f5e"} />
          ))}
        </Panel>

        <Panel title="Languages" sub="Runs per language">
          {languages.map(([name, count]) => (
            <Bar key={name} label={name} value={`${count} ${t("home.executions")}`}
              width={(count / maxRuns) * 100} color="linear-gradient(90deg, #38bdf8, #6366f1)" />
          ))}
        </Panel>

        <Panel title="Topic mastery" sub="Solved problems in each topic">
          {topicRows.map(([tag, { done, total }]) => (
            <Bar key={tag} label={pretty(tag)} value={`${done}/${total}`}
              width={percent(done, total)} color="linear-gradient(90deg, #f59e0b, #ec4899)" />
          ))}
        </Panel>

        <Panel title="Most attempted" sub="Problems you submitted most often">
          {mostTried.length === 0 ? empty : mostTried.map(([id, { title, count }]) => (
            <Bar key={id} label={`${solved.has(Number(id)) ? "✔ " : ""}${title}`} value={count}
              width={(count / mostTried[0][1].count) * 100} color="#3b82f6" />
          ))}
        </Panel>
      </div>
    </div>
  );
}
