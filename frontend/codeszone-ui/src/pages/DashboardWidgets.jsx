import React from "react";
import { BarChart3, ClipboardList, Code2, Flame, Medal, Send, Sparkles, Target, Trophy } from "lucide-react";
import useLanguage from "../i18n/useLanguage";
import "./DashboardWidgets.css";

const DIFFICULTIES = [
  { key: "EASY", tone: "easy" },
  { key: "MEDIUM", tone: "medium" },
  { key: "HARD", tone: "hard" }
];
const WEEKS = 17;

/** Text from the translation file, with an English fallback if a language has no entry yet. */
const fill = (text, params) => (params ? text.replace(/\{(\w+)\}/g, (m, k) => (params[k] ?? m)) : text);

function useText() {
  const { t } = useLanguage();
  return (key, fallback, params) => {
    const value = t(key, params);
    return !value || value === key ? fill(fallback, params) : value;
  };
}

const dayKey = (date) => date.toLocaleDateString("en-CA");
const pretty = (value) => String(value || "").toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

function ago(iso, language) {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return "";
  const seconds = Math.round((then.getTime() - Date.now()) / 1000);
  const abs = Math.abs(seconds);
  try {
    const rtf = new Intl.RelativeTimeFormat(language, { numeric: "auto" });
    if (abs < 60) return rtf.format(seconds, "second");
    if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute");
    if (abs < 86400) return rtf.format(Math.round(seconds / 3600), "hour");
    if (abs < 86400 * 30) return rtf.format(Math.round(seconds / 86400), "day");
    return then.toLocaleDateString(language);
  } catch {
    return then.toLocaleDateString();
  }
}

/** Streaks and a calendar of the last weeks, worked out from the user's own submissions. */
function activity(submissions) {
  const counts = new Map();
  for (const s of submissions || []) {
    const d = new Date(s.submittedAt);
    if (!Number.isNaN(d.getTime())) counts.set(dayKey(d), (counts.get(dayKey(d)) || 0) + 1);
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const start = new Date(today);
  start.setDate(start.getDate() - ((WEEKS - 1) * 7 + today.getDay()));
  const cells = [];
  let activeDays = 0;
  let total = 0;
  for (let i = 0; i < WEEKS * 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    if (d > today) {
      cells.push(null);
      continue;
    }
    const n = counts.get(dayKey(d)) || 0;
    if (n > 0) activeDays++;
    total += n;
    cells.push({ date: d, count: n, level: n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : 4 });
  }

  // current streak: counts back from today, or from yesterday if nothing was submitted yet today
  let current = 0;
  const cursor = new Date(today);
  if (!counts.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (counts.has(dayKey(cursor))) {
    current++;
    cursor.setDate(cursor.getDate() - 1);
  }

  let longest = 0;
  let run = 0;
  let previous = null;
  for (const key of [...counts.keys()].sort()) {
    const day = new Date(`${key}T00:00:00`);
    run = previous && Math.round((day - previous) / 86400000) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  return { cells, current, longest, activeDays, total };
}

/** Shortcuts to the main places. */
export function QuickActions({ go, navigate }) {
  const x = useText();
  const items = [
    { icon: Code2, tone: "blue", title: x("dw.qaSolve", "Solve problems"), sub: x("dw.qaSolveSub", "Practice and level up"), run: () => go("problems") },
    { icon: Trophy, tone: "amber", title: x("dw.qaContest", "Join a contest"), sub: x("dw.qaContestSub", "Compete live"), run: () => go("competitions") },
    { icon: ClipboardList, tone: "violet", title: x("dw.qaAssess", "Create assessment"), sub: x("dw.qaAssessSub", "Test candidates"), run: () => navigate("/assessments/create") },
    { icon: Send, tone: "teal", title: x("dw.qaSubs", "My submissions"), sub: x("dw.qaSubsSub", "Review your code"), run: () => go("submissions") },
    { icon: BarChart3, tone: "rose", title: x("dw.qaStats", "Analytics"), sub: x("dw.qaStatsSub", "See your progress"), run: () => go("analytics") }
  ];
  return (
    <section className="cz-dw-quick" aria-label={x("dw.quick", "Quick actions")}>
      {items.map(({ icon: Icon, tone, title, sub, run }) => (
        <button key={title} type="button" className={`cz-dw-qa ${tone}`} onClick={run}>
          <span className="cz-dw-qa-icon"><Icon size={20} aria-hidden="true" /></span>
          <span className="cz-dw-qa-text"><strong>{title}</strong><small>{sub}</small></span>
        </button>
      ))}
    </section>
  );
}

/** Solved / total for each difficulty, plus the share of accepted submissions. */
export function DifficultyProgress({ dashData, problems }) {
  const x = useText();
  const solved = new Set(dashData.solvedProblemIds || []);
  const subs = dashData.submissions || [];
  const accepted = subs.filter((s) => s.status === "ACCEPTED").length;
  const rate = subs.length ? Math.round((accepted / subs.length) * 100) : 0;
  const label = { EASY: x("home.easy", "Easy"), MEDIUM: x("home.medium", "Medium"), HARD: x("home.hard", "Hard") };

  return (
    <div className="cz-glass-panel cz-dw-panel">
      <div className="cz-dw-head">
        <div>
          <h3><Target size={18} aria-hidden="true" /> {x("dw.progress", "Your progress")}</h3>
          <p>{x("dw.progressSub", "Problems solved by difficulty")}</p>
        </div>
      </div>
      {DIFFICULTIES.map(({ key, tone }) => {
        const all = problems.filter((p) => p.difficulty === key);
        const done = all.filter((p) => solved.has(p.id)).length;
        return (
          <div className="cz-dw-bar" key={key}>
            <div className="cz-dw-bar-label"><span>{label[key]}</span><span>{done} / {all.length}</span></div>
            <div className="cz-dw-track" role="progressbar" aria-valuemin={0} aria-valuemax={all.length} aria-valuenow={done} aria-label={label[key]}>
              <div className={`cz-dw-fill ${tone}`} style={{ width: all.length ? `${(done / all.length) * 100}%` : "0%" }} />
            </div>
          </div>
        );
      })}
      <div className="cz-dw-rate">
        <div className="cz-dw-ring" style={{ "--p": rate }} aria-hidden="true"><span>{rate}%</span></div>
        <div>
          <strong>{x("dw.acceptance", "Acceptance rate")}</strong>
          <small>{x("dw.acceptanceSub", "{n} of {total} submissions accepted", { n: accepted, total: subs.length })}</small>
        </div>
      </div>
    </div>
  );
}

export function ActivityPanel({ submissions }) {
  const x = useText();
  const { language } = useLanguage();
  const a = activity(submissions);
  const summary = x("dw.actSummary", "{n} submissions in the last {w} weeks", { n: a.total, w: WEEKS });
  return (
    <div className="cz-glass-panel cz-dw-panel">
      <div className="cz-dw-head">
        <div>
          <h3><Flame size={18} aria-hidden="true" /> {x("dw.activity", "Coding activity")}</h3>
          <p>{summary}</p>
        </div>
      </div>
      <div className="cz-dw-streaks">
        <div><strong>{a.current}</strong><small>{x("dw.streak", "Day streak")}</small></div>
        <div><strong>{a.longest}</strong><small>{x("dw.longest", "Longest streak")}</small></div>
        <div><strong>{a.activeDays}</strong><small>{x("dw.activeDays", "Active days")}</small></div>
      </div>
      <div className="cz-dw-heat" role="img" aria-label={summary}>
        {a.cells.map((c, i) => (
          <span key={i} className={c ? `cz-dw-cell l${c.level}` : "cz-dw-cell empty"}
            title={c ? `${c.count} - ${c.date.toLocaleDateString(language)}` : undefined} />
        ))}
      </div>
      <div className="cz-dw-legend" aria-hidden="true">
        <span>{x("dw.less", "Less")}</span>
        {[0, 1, 2, 3, 4].map((l) => <span key={l} className={`cz-dw-cell l${l}`} />)}
        <span>{x("dw.more", "More")}</span>
      </div>
    </div>
  );
}

function RecentSubmissions({ submissions, navigate, go }) {
  const x = useText();
  const { language } = useLanguage();
  const rows = (submissions || []).slice(0, 5);
  return (
    <div className="cz-glass-panel cz-dw-panel">
      <div className="cz-dw-head">
        <div>
          <h3><Send size={18} aria-hidden="true" /> {x("dw.recent", "Recent submissions")}</h3>
          <p>{x("dw.recentSub", "Your latest attempts")}</p>
        </div>
        {rows.length > 0 && <button type="button" className="cz-dw-link" onClick={() => go("submissions")}>{x("dw.viewAll", "View all")}</button>}
      </div>
      {rows.length === 0 ? (
        <p className="cz-dw-empty">{x("dw.noSubs", "No submissions yet. Solve a problem to see it here.")}</p>
      ) : (
        <ul className="cz-dw-list">
          {rows.map((s) => (
            <li key={s.id}>
              <button type="button" className="cz-dw-row" onClick={() => navigate(`/problems/${s.problemId}`)}>
                <span className="cz-dw-row-main">
                  <strong>{s.problemTitle}</strong>
                  <small>{s.language} · {ago(s.submittedAt, language)}</small>
                </span>
                <span className={`cz-dw-status ${s.status === "ACCEPTED" ? "ok" : "bad"}`}>{pretty(s.status)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Recommended({ dashData, problems, navigate }) {
  const x = useText();
  const solved = new Set(dashData.solvedProblemIds || []);
  const order = { EASY: 0, MEDIUM: 1, HARD: 2 };
  const unsolved = problems.filter((p) => !solved.has(p.id)).sort((a, b) => order[a.difficulty] - order[b.difficulty] || a.id - b.id);
  const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);
  const daily = unsolved.length ? unsolved[dayOfYear % unsolved.length] : null;
  const next = unsolved.filter((p) => p !== daily).slice(0, 3);
  const level = { EASY: x("home.easy", "Easy"), MEDIUM: x("home.medium", "Medium"), HARD: x("home.hard", "Hard") };

  return (
    <div className="cz-glass-panel cz-dw-panel">
      <div className="cz-dw-head">
        <div>
          <h3><Sparkles size={18} aria-hidden="true" /> {x("dw.recommended", "Recommended for you")}</h3>
          <p>{x("dw.recommendedSub", "Unsolved problems, easiest first")}</p>
        </div>
      </div>
      {!daily ? (
        <p className="cz-dw-empty">{problems.length ? x("dw.allSolved", "You have solved every problem. Great work!") : x("dw.noProblems", "No problems available yet.")}</p>
      ) : (
        <>
          <div className="cz-dw-daily">
            <span className="cz-dw-tag">{x("dw.daily", "Daily challenge")}</span>
            <h4>{daily.title}</h4>
            <p>{(daily.topicTags || []).slice(0, 3).join(" · ")}</p>
            <div className="cz-dw-daily-foot">
              <span className={`cz-dw-diff ${daily.difficulty.toLowerCase()}`}>{level[daily.difficulty]}</span>
              <button type="button" className="cz-dw-btn" onClick={() => navigate(`/problems/${daily.id}`)}>{x("dw.solveNow", "Solve now")}</button>
            </div>
          </div>
          <ul className="cz-dw-list">
            {next.map((p) => (
              <li key={p.id}>
                <button type="button" className="cz-dw-row" onClick={() => navigate(`/problems/${p.id}`)}>
                  <span className="cz-dw-row-main">
                    <strong>{p.title}</strong>
                    <small>{(p.topicTags || []).slice(0, 2).join(", ")}</small>
                  </span>
                  <span className={`cz-dw-diff ${p.difficulty.toLowerCase()}`}>{level[p.difficulty]}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function TopCoders({ leaderboard, myId, go }) {
  const x = useText();
  const rows = (leaderboard || []).slice(0, 5);
  return (
    <div className="cz-glass-panel cz-dw-panel">
      <div className="cz-dw-head">
        <div>
          <h3><Medal size={18} aria-hidden="true" /> {x("dw.top", "Top coders")}</h3>
          <p>{x("dw.topSub", "Highest points on CodeZone")}</p>
        </div>
        <button type="button" className="cz-dw-link" onClick={() => go("leaderboard")}>{x("dw.viewAll", "View all")}</button>
      </div>
      {rows.length === 0 ? (
        <p className="cz-dw-empty">{x("dw.noCoders", "No rankings yet.")}</p>
      ) : (
        <ol className="cz-dw-list cz-dw-top">
          {rows.map((r, i) => (
            <li key={r.userId} className={myId != null && r.userId === myId ? "me" : ""}>
              <span className={`cz-dw-pos p${i + 1}`}>{i + 1}</span>
              <span className="cz-dw-avatar" aria-hidden="true">{(r.name || "?").charAt(0).toUpperCase()}</span>
              <span className="cz-dw-row-main"><strong>{r.name}</strong><small>{r.solved} {x("home.colSolved", "solved")}</small></span>
              <span className="cz-dw-points">{r.points} {x("home.pts", "pts")}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** The extra rows under the main overview: activity, recent work, recommendations and the top of the ranking. */
export function DashboardExtras({ dashData, problems, myId, go, navigate }) {
  return (
    <>
      <section className="cz-dw-grid">
        <ActivityPanel submissions={dashData.submissions} />
        <RecentSubmissions submissions={dashData.submissions} navigate={navigate} go={go} />
      </section>
      <section className="cz-dw-grid">
        <Recommended dashData={dashData} problems={problems} navigate={navigate} />
        <TopCoders leaderboard={dashData.leaderboard} myId={myId} go={go} />
      </section>
    </>
  );
}
