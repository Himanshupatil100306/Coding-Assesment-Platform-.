import React from "react";
import "./RuntimeUsage.css";

const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

/** Submissions per programming language: share of your total and how many were accepted. */
export default function RuntimeUsage({ dashData }) {
  const subs = dashData.submissions || [];
  const total = Object.values(dashData.runtimeCounts || {}).reduce((sum, n) => sum + n, 0);

  const rows = Object.entries(dashData.runtimeCounts || {})
    .map(([language, count], order) => {
      const mine = subs.filter((s) => String(s.language).toLowerCase() === language.toLowerCase());
      return { language, count, order, accepted: mine.filter((s) => s.status === "ACCEPTED").length };
    })
    .sort((a, b) => b.count - a.count || a.order - b.order); // most used first

  const top = rows[0]?.count > 0 ? rows[0] : null;
  const used = rows.filter((r) => r.count > 0).length;

  return (
    <div className="cz-glass-panel cz-ru">
      <div className="cz-ru-head">
        <div>
          <h3>Submissions by Language</h3>
          <p>Your saved submissions per programming language, all time</p>
        </div>
        <span className="cz-ru-total"><strong>{total}</strong> total</span>
      </div>

      {top && (
        <div className="cz-ru-summary">
          <div><small>Most used</small><strong>{top.language}</strong></div>
          <div><small>Languages used</small><strong>{used} of {rows.length}</strong></div>
          <div><small>Accepted</small><strong>{rows.reduce((sum, r) => sum + r.accepted, 0)}</strong></div>
        </div>
      )}

      <ul className="cz-ru-list">
        {rows.map((r) => (
          <li key={r.language} className={r.count === 0 ? "idle" : ""}>
            <div className="cz-ru-line">
              <strong>{r.language}</strong>
              <span>{r.count} {r.count === 1 ? "submission" : "submissions"}{total ? ` · ${percent(r.count, total)}%` : ""}</span>
            </div>
            <div className="cz-ru-track" role="img" aria-label={`${r.language}: ${percent(r.count, total)} percent of submissions`}>
              <div style={{ width: `${percent(r.count, total)}%` }} />
            </div>
            {r.count > 0 && <small>{r.accepted} accepted ({percent(r.accepted, r.count)}%)</small>}
          </li>
        ))}
      </ul>

      {!total && <p className="cz-ru-empty">No submissions yet. Submit a solution to see your language usage.</p>}
    </div>
  );
}
