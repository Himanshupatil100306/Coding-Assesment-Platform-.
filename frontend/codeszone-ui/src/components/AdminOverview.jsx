import React, { useEffect, useState } from "react";
import {
  Award, BarChart3, CheckSquare, ClipboardCheck, Lightbulb, ShieldCheck, Star, Trophy, Users as UsersIcon, Zap
} from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import { formatDateTime, liveStatus } from "../services/competitionUtils";
import "../pages/DashboardWidgets.css"; // same widgets as the user dashboard

const date = (value) => new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const BADGE = { LIVE: "cz-dw-status ok", UPCOMING: "cz-dw-diff medium", COMPLETED: "cz-dw-diff easy" };

function Panel({ icon: Icon, title, sub, onViewAll, children }) {
  return (
    <div className="cz-glass-panel cz-dw-panel">
      <div className="cz-dw-head">
        <div>
          <h3><Icon size={18} aria-hidden="true" /> {title}</h3>
          <p>{sub}</p>
        </div>
        {onViewAll && <button type="button" className="cz-dw-link" onClick={onViewAll}>View all</button>}
      </div>
      {children}
    </div>
  );
}

/** A short list of clickable rows; null means still loading, false means the request failed. */
function Rows({ items, empty, onOpen, render }) {
  if (items === null) return <p className="cz-dw-empty">Loading…</p>;
  if (items === false) return <p className="cz-dw-empty">Could not load this. Check that the backend is running.</p>;
  if (!items.length) return <p className="cz-dw-empty">{empty}</p>;
  return (
    <ul className="cz-dw-list">
      {items.slice(0, 5).map((item) => (
        <li key={item.id}>
          <button type="button" className="cz-dw-row" onClick={onOpen}>{render(item)}</button>
        </li>
      ))}
    </ul>
  );
}

const Main = ({ title, sub }) => (
  <span className="cz-dw-row-main"><strong>{title}</strong><small>{sub}</small></span>
);

export default function AdminOverview({ problems, users, go }) {
  const { t, te } = useLanguage();
  const [contests, setContests] = useState(null);
  const [requests, setRequests] = useState(null);
  const [certificates, setCertificates] = useState(null);

  useEffect(() => {
    api.get("/admin/competitions")
      .then((res) => {
        const now = res.data.serverNowMs;
        const order = { LIVE: 0, UPCOMING: 1, COMPLETED: 2 };
        setContests((res.data.competitions || [])
          .map((c) => ({ ...c, live: liveStatus(c, now) }))
          .sort((a, b) => order[a.live] - order[b.live] || b.scheduledStartMs - a.scheduledStartMs));
      })
      .catch(() => setContests(false));
    api.get("/admin/organizer-applications")
      .then((res) => setRequests(res.data.filter((r) => r.status === "PENDING")))
      .catch(() => setRequests(false));
    api.get("/admin/certifications")
      .then((res) => setCertificates(res.data.certificates.filter((c) => !c.revoked)))
      .catch(() => setCertificates(false));
  }, []);

  const active = users.filter((u) => u.active).length;
  const stats = [
    ["purple", CheckSquare, "rgba(139, 92, 246, 0.25)", "#c4b5fd", t("admin.totalProblems"), problems.length, t("admin.subProblems")],
    ["teal", UsersIcon, "rgba(20, 184, 166, 0.25)", "#5eead4", t("admin.totalUsers"), users.length, t("admin.subUsers")],
    ["amber", Star, "rgba(245, 158, 11, 0.25)", "#fcd34d", t("admin.activeUsers"), active, t("admin.subActive")],
    ["blue", Award, "rgba(56, 189, 248, 0.25)", "#7dd3fc", t("admin.blockedUsers"), users.length - active, t("admin.subBlocked")]
  ];

  const actions = [
    ["blue", Zap, t("admin.addNav"), "Create a new problem", "add"],
    ["amber", Trophy, t("admin.manageCompetitions"), "Create and run contests", "competitions"],
    ["violet", Award, "Certifications", "Milestones and languages", "certifications"],
    ["teal", ShieldCheck, t("org.adminNav"), "Review applications", "organizers"],
    ["rose", UsersIcon, t("home.users"), "Block or unblock", "users"],
    ["blue", Lightbulb, t("learn.nav"), "Help users learn", "learn"]
  ];

  const levels = ["EASY", "MEDIUM", "HARD"];
  const count = (list) => (Array.isArray(list) ? list.length : "-");

  return (
    <>
      <section className="cz-stats-grid">
        {stats.map(([tone, Icon, background, color, label, value, hint]) => (
          <div className={`cz-stat-card ${tone}`} key={tone}>
            <div className="cz-stat-top">
              <div className="cz-stat-icon" style={{ background, color }}><Icon size={22} /></div>
              <div>
                <div style={{ fontSize: "13px", color: "#cbd5e1", fontWeight: 600 }}>{label}</div>
                <div className="cz-stat-value">{value}</div>
              </div>
            </div>
            <div className="cz-stat-sub">{hint}</div>
          </div>
        ))}
      </section>

      <section className="cz-dw-quick" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }} aria-label="Quick actions">
        {actions.map(([tone, Icon, title, sub, tab]) => (
          <button key={tab} type="button" className={`cz-dw-qa ${tone}`} onClick={() => go(tab)}>
            <span className="cz-dw-qa-icon"><Icon size={20} aria-hidden="true" /></span>
            <span className="cz-dw-qa-text"><strong>{title}</strong><small>{sub}</small></span>
          </button>
        ))}
      </section>

      <section className="cz-dw-grid">
        <Panel icon={BarChart3} title={t("admin.byDifficulty")} sub="Share of the problem bank" onViewAll={() => go("problems")}>
          {levels.map((level) => {
            const n = problems.filter((p) => p.difficulty === level).length;
            return (
              <div className="cz-dw-bar" key={level}>
                <div className="cz-dw-bar-label"><span>{te("difficulty", level)}</span><span>{n}</span></div>
                <div className="cz-dw-track">
                  <div className={`cz-dw-fill ${level.toLowerCase()}`} style={{ width: problems.length ? `${(n / problems.length) * 100}%` : "0%" }} />
                </div>
              </div>
            );
          })}
        </Panel>

        <Panel icon={ClipboardCheck} title="Platform summary" sub="What needs your attention">
          <div className="cz-dw-streaks">
            <div><strong>{Array.isArray(contests) ? contests.filter((c) => c.live !== "COMPLETED").length : "-"}</strong><small>Open contests</small></div>
            <div><strong>{count(requests)}</strong><small>Pending requests</small></div>
            <div><strong>{count(certificates)}</strong><small>Certificates issued</small></div>
          </div>
        </Panel>
      </section>

      <section className="cz-dw-grid">
        <Panel icon={Trophy} title="Contests" sub="Live and upcoming first" onViewAll={() => go("competitions")}>
          <Rows items={contests} empty="No contests yet." onOpen={() => go("competitions")} render={(c) => (
            <>
              <Main title={c.name} sub={`${formatDateTime(c.scheduledStartMs)} · ${c.participantCount} participants`} />
              <span className={BADGE[c.live]}>{c.live}</span>
            </>
          )} />
        </Panel>

        <Panel icon={ShieldCheck} title="Pending organizer requests" sub="Waiting for your review" onViewAll={() => go("organizers")}>
          <Rows items={requests} empty="No requests are waiting." onOpen={() => go("organizers")} render={(r) => (
            <Main title={r.fullName} sub={`${r.organizationName} · ${date(r.submittedAt)}`} />
          )} />
        </Panel>
      </section>

      <section className="cz-dw-grid">
        <Panel icon={Award} title="Recent certificates" sub="Latest ones earned by users" onViewAll={() => go("certifications")}>
          <Rows items={certificates} empty="No certificates issued yet." onOpen={() => go("certifications")} render={(c) => (
            <Main title={c.name} sub={`${c.title} · ${date(c.issuedAt)}`} />
          )} />
        </Panel>

        <Panel icon={UsersIcon} title={t("admin.recentUsers")} sub="Accounts on CodeZone" onViewAll={() => go("users")}>
          <Rows items={users} empty="No users yet." onOpen={() => go("users")} render={(u) => (
            <>
              <Main title={u.name} sub={u.email} />
              <span className={`cz-dw-status ${u.active ? "ok" : "bad"}`}>{u.active ? te("role", u.role) : t("admin.blocked")}</span>
            </>
          )} />
        </Panel>
      </section>
    </>
  );
}
