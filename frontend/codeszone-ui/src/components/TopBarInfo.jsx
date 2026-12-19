import React from "react";
import { CheckCircle2, Flame, Send } from "lucide-react";
import useLanguage from "../i18n/useLanguage";
import "./TopBarInfo.css";

const dayKey = (date) => date.toLocaleDateString("en-CA");

/** Left and middle part of the top bar: where you are, today's date and your live numbers. */
export default function TopBarInfo({ title, dashData, totalProblems }) {
  const { language } = useLanguage();
  const days = new Set();
  let today = 0;
  const now = new Date();
  (dashData.submissions || []).forEach((s) => {
    if (!s.submittedAt) return;
    const key = dayKey(new Date(s.submittedAt));
    days.add(key);
    if (key === dayKey(now)) today += 1;
  });

  // Days in a row with a submission, counted from today (or from yesterday if nothing yet today)
  let streak = 0;
  const cursor = new Date();
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (days.has(dayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const solved = dashData.solvedCount || 0;
  const progress = totalProblems ? Math.min(100, (solved / totalProblems) * 100) : 0;

  return (
    <>
      <div className="cz-tb-title">
        <small>CodeZone /</small>
        <strong>{title}</strong>
        <span>{now.toLocaleDateString(language, { weekday: "long", day: "numeric", month: "long" })}</span>
      </div>

      <div className="cz-tb-chips">
        <div className="cz-tb-chip">
          <Flame size={18} color="#f97316" aria-hidden="true" />
          <div><strong>{streak}</strong><small>Day streak</small></div>
        </div>
        <div className="cz-tb-chip">
          <Send size={18} color="#3b82f6" aria-hidden="true" />
          <div><strong>{today}</strong><small>Submitted today</small></div>
        </div>
        <div className="cz-tb-chip">
          <CheckCircle2 size={18} color="#10b981" aria-hidden="true" />
          <div>
            <strong>{solved}/{totalProblems}</strong><small>Solved</small>
            <i><b style={{ width: `${progress}%` }} /></i>
          </div>
        </div>
      </div>
    </>
  );
}
