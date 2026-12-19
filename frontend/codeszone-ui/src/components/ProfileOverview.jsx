import React, { useEffect, useMemo, useState } from "react";
import { Award, Lock, Pencil } from "lucide-react";
import api from "../services/api";
import { formatDateTime } from "../services/competitionUtils";
import "./ProfileOverview.css";

const RANGES = [
  { months: 3, label: "Last 3 Months" },
  { months: 6, label: "Last 6 Months" },
  { months: 12, label: "Last 12 Months" },
];
const LEVELS = ["No Badge", "Bronze Badge", "Silver Badge", "Gold Badge"];
const MEDALS = ["Bronze", "Silver", "Gold"];
const DAY_MS = 86400000;

const dayKey = (date) => date.toLocaleDateString("en-CA");
const pretty = (tag) => String(tag).toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const maskEmail = (email) => {
  const [name, domain] = String(email || "").split("@");
  return domain ? `${name.slice(0, Math.max(2, name.length - 4))}****@${domain}` : "";
};

/** Weeks (Sunday first) that cover the last `months` months, ending today. */
function buildWeeks(months) {
  const end = new Date();
  end.setHours(12, 0, 0, 0);
  const start = new Date(end);
  start.setMonth(start.getMonth() - months);
  start.setDate(start.getDate() - start.getDay());
  const weeks = [];
  for (const day = new Date(start); day <= end; ) {
    const week = [];
    for (let i = 0; i < 7; i += 1) {
      week.push(day <= end ? new Date(day) : null); // days after today are left empty
      day.setDate(day.getDate() + 1);
    }
    weeks.push(week);
  }
  return weeks;
}

/** Longest run of days in a row with at least one submission. */
function longestStreak(dayKeys) {
  const days = [...dayKeys].sort();
  let best = 0;
  let run = 0;
  days.forEach((key, i) => {
    const gap = i === 0 ? null : Math.round((new Date(`${key}T12:00`) - new Date(`${days[i - 1]}T12:00`)) / DAY_MS);
    run = gap === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

function makeBadge(name, value, tiers, hint) {
  const reached = tiers.filter((tier) => value >= tier).length;
  const target = tiers[Math.min(reached, tiers.length - 1)];
  return {
    name, value, target, reached,
    hint: reached >= tiers.length ? "You have earned every badge level" : `${hint.replace("{n}", target)} to get ${MEDALS[reached]} Badge`,
  };
}

export default function ProfileOverview({ user, account, dashData, problems, onEdit }) {
  const [months, setMonths] = useState(6);
  const [contests, setContests] = useState(null); // null = loading
  const [certificates, setCertificates] = useState(null);

  useEffect(() => {
    let active = true;
    api.get("/competitions")
      .then((res) => { if (active) setContests((res.data.competitions || []).filter((c) => c.joined)); })
      .catch(() => { if (active) setContests([]); });
    api.get("/certifications")
      .then((res) => { if (active) setCertificates(res.data.certificates || []); })
      .catch(() => { if (active) setCertificates([]); });
    return () => { active = false; };
  }, []);

  const subs = dashData.submissions || [];
  const profile = account.profile || {};
  const solved = new Set(dashData.solvedProblemIds || []);

  const perDay = useMemo(() => {
    const counts = {};
    subs.forEach((s) => {
      if (!s.submittedAt) return;
      const key = dayKey(new Date(s.submittedAt));
      counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [subs]);

  const weeks = useMemo(() => buildWeeks(months), [months]);
  const inRange = weeks.flat().filter(Boolean).reduce((sum, day) => sum + (perDay[dayKey(day)] || 0), 0);
  const level = (count) => (count === 0 ? 0 : count < 3 ? 1 : count < 6 ? 2 : count < 10 ? 3 : 4);

  // month names above the first week that starts in a new month
  const monthLabels = weeks.map((week, i) => {
    const first = week.find(Boolean);
    const prev = i > 0 ? weeks[i - 1].find(Boolean) : null;
    return first && (!prev || prev.getMonth() !== first.getMonth()) ? first.toLocaleDateString("en", { month: "short" }) : "";
  });

  const solvedBy = (difficulty) => problems.filter((p) => p.difficulty === difficulty && solved.has(p.id)).length;
  const totalBy = (difficulty) => problems.filter((p) => p.difficulty === difficulty).length;

  const languages = new Set(subs.filter((s) => s.status === "ACCEPTED").map((s) => s.language));
  const badges = [
    makeBadge("Problem Solver", solved.size, [5, 25, 50], "Solve {n} problems"),
    makeBadge("Daily Streak", longestStreak(new Set(Object.keys(perDay))), [3, 7, 30], "Maintain a streak for {n} days"),
    makeBadge("Contest Contender", contests?.length || 0, [1, 5, 10], "Participate in {n} contests"),
    makeBadge("Language Explorer", languages.size, [2, 3, 5], "Solve problems in {n} languages"),
  ];

  const topics = {};
  problems.forEach((p) => {
    if (!solved.has(p.id)) return;
    (p.topicTags || []).forEach((tag) => { topics[tag] = (topics[tag] || 0) + 1; });
  });
  const topTopics = Object.entries(topics).sort((a, b) => b[1] - a[1]).slice(0, 8);

  const initials = (user?.name || "CZ").split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  const occupation = profile.work ? `Work: ${profile.work}` : profile.education ? `Education: ${profile.education}` : "Not set";
  const rows = [
    ["Name", user?.name],
    ["Email", maskEmail(account.email)],
    ["Location", profile.location || "Not set"],
    ["Student/Professional", occupation.length > 60 ? `${occupation.slice(0, 60)}…` : occupation],
    ["Account type", user?.role === "ADMIN" ? "Admin" : "User"],
  ];

  return (
    <div className="cz-pf">
      <div className="cz-pf-main cz-glass-panel">
        <header className="cz-pf-head">
          <div className="cz-pf-avatar" aria-hidden="true">{initials}</div>
          <h2>{user?.name}</h2>
          <button type="button" onClick={onEdit} title="Edit profile" aria-label="Edit profile"><Pencil size={16} /></button>
        </header>

        <dl className="cz-pf-info">
          {rows.map(([label, value]) => (
            <div key={label}><dt>{label}:</dt><dd>{value}</dd></div>
          ))}
        </dl>

        <section>
          <div className="cz-pf-title">
            <h3>Submissions Heat Map</h3>
            <select value={months} onChange={(e) => setMonths(Number(e.target.value))} aria-label="Time range">
              {RANGES.map((r) => <option key={r.months} value={r.months}>{r.label}</option>)}
            </select>
          </div>
          <div className="cz-pf-heat-wrap">
            <div className="cz-pf-heat-days" aria-hidden="true"><span>Sun</span><span /><span>Tue</span><span /><span>Thu</span><span /><span>Sat</span></div>
            <div>
              <div className="cz-pf-heat" style={{ gridTemplateColumns: `repeat(${weeks.length}, 13px)` }}>
                {weeks.map((week) => week.map((day, row) => {
                  if (!day) return <i key={`${dayKey(weeks[0][0] || new Date())}-${row}-${Math.random()}`} className="empty" />;
                  const count = perDay[dayKey(day)] || 0;
                  return <i key={dayKey(day)} className={`l${level(count)}`} title={`${day.toLocaleDateString()}: ${count} submissions`} />;
                }))}
              </div>
              <div className="cz-pf-months" style={{ gridTemplateColumns: `repeat(${weeks.length}, 13px)` }} aria-hidden="true">
                {monthLabels.map((label, i) => <span key={i}>{label}</span>)}
              </div>
            </div>
          </div>
          <p className="cz-pf-muted">{inRange} submissions in the last {months} months</p>
        </section>

        <section>
          <h3>Total Problems Solved: {solved.size}</h3>
          <div className="cz-pf-levels">
            {["EASY", "MEDIUM", "HARD"].map((d) => (
              <div key={d} className={d.toLowerCase()}><strong>{solvedBy(d)}</strong><small>{pretty(d)} of {totalBy(d)}</small></div>
            ))}
          </div>
        </section>

        <section>
          <h3>Contests ({contests?.length ?? 0})</h3>
          {contests === null && <p className="cz-pf-muted">Loading…</p>}
          {contests?.length === 0 && <p className="cz-pf-muted">None</p>}
          {contests?.slice(0, 6).map((c) => (
            <div className="cz-pf-line" key={c.id}><span>{c.name}</span><small>{formatDateTime(c.scheduledStartMs)}</small></div>
          ))}
        </section>

        <section>
          <h3>Topics Practiced ({topTopics.length})</h3>
          {topTopics.length === 0 ? <p className="cz-pf-muted">Solve a problem to see your topics.</p> : (
            <div className="cz-pf-tags">{topTopics.map(([tag, n]) => <span key={tag}>{pretty(tag)} <b>{n}</b></span>)}</div>
          )}
        </section>
      </div>

      <aside className="cz-pf-side">
        <div className="cz-glass-panel">
          <h3 className="cz-pf-center">CodeZone Rank</h3>
          {dashData.totalPoints > 0 ? (
            <p className="cz-pf-rank"><strong>{dashData.rank}</strong><span>{dashData.totalPoints} points</span></p>
          ) : (
            <p className="cz-pf-muted cz-pf-center">Solve a problem to get on the leaderboard. Each different problem you solve earns 2 points.</p>
          )}
        </div>

        <div className="cz-glass-panel">
          <h3 className="cz-pf-center">Certificates</h3>
          {certificates === null && <p className="cz-pf-muted cz-pf-center">Loading…</p>}
          {certificates?.length === 0 && <p className="cz-pf-muted cz-pf-center">No certificates yet. Reach a milestone to earn one.</p>}
          {certificates?.slice(0, 4).map((c) => (
            <div className="cz-pf-line" key={c.id}><span><Award size={15} /> {c.title}</span><small>{new Date(c.issuedAt).toLocaleDateString()}</small></div>
          ))}
        </div>

        <div className="cz-glass-panel">
          <h3 className="cz-pf-center">Badges</h3>
          {badges.map((b) => (
            <div className="cz-pf-badge" key={b.name}>
              <span className={`cz-pf-medal m${b.reached}`}>{b.reached ? <Award size={18} /> : <Lock size={16} />}</span>
              <div>
                <strong>{b.name} - {LEVELS[b.reached]}</strong>
                <small>{Math.min(b.value, b.target)} / {b.target}</small>
                <div className="cz-pf-track"><div style={{ width: `${Math.min(100, (b.value / b.target) * 100)}%` }} /></div>
                <small>{b.hint}</small>
              </div>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
