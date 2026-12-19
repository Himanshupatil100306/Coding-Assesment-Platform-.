import React, { useEffect, useState } from "react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import LeaderboardPodium from "./LeaderboardPodium";
import "./LeaderboardTab.css";

const PERIODS = [
  { key: "daily", label: "Daily", note: "Today" },
  { key: "weekly", label: "Weekly", note: "This week, from Monday" },
  { key: "monthly", label: "Monthly", note: "This month" },
  { key: "all", label: "All Time", note: "Since the beginning" },
];

export default function LeaderboardTab({ allTimeRows = [] }) {
  const { t } = useLanguage();
  const [period, setPeriod] = useState("all");
  const [result, setResult] = useState({ period: null, rows: [], failed: false });

  useEffect(() => {
    if (period === "all") return undefined;
    let cancelled = false; // ignore a slow answer for a period that is no longer selected
    api.get("/dashboard/leaderboard", { params: { period } })
      .then((res) => { if (!cancelled) setResult({ period, rows: res.data, failed: false }); })
      .catch(() => { if (!cancelled) setResult({ period, rows: [], failed: true }); });
    return () => { cancelled = true; };
  }, [period]);

  const loading = period !== "all" && result.period !== period;
  const rows = period === "all" ? allTimeRows : loading ? [] : result.rows;
  const message = loading ? "Loading…"
    : period !== "all" && result.failed ? "Could not load this ranking."
    : rows.length === 0 ? "No submissions in this period yet."
    : "";

  return (
    <div className="cz-glass-panel">
      <div className="cz-lb-head">
        <div>
          <h2>🏆 {t("home.globalLeaderboard")}</h2>
          <small>{PERIODS.find((p) => p.key === period).note}</small>
        </div>
        <div className="cz-lb-switch" role="group" aria-label="Time period">
          {PERIODS.map((p) => (
            <button key={p.key} type="button" className={period === p.key ? "active" : ""}
              aria-pressed={period === p.key} onClick={() => setPeriod(p.key)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <LeaderboardPodium rows={rows} pointsLabel={t("home.pts")} />

      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr style={{ borderBottom: "1px solid #334155", textAlign: "left", color: "#94a3b8" }}>
            <th style={{ padding: "12px" }}>{t("home.colRank")}</th>
            <th style={{ padding: "12px" }}>{t("home.colCoder")}</th>
            <th style={{ padding: "12px" }}>{t("home.colSolved")}</th>
            <th style={{ padding: "12px" }}>{t("home.colTotalSubmissions")}</th>
            <th style={{ padding: "12px" }}>{t("home.colTotalPoints")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => (
            <tr key={row.userId} style={{ borderBottom: "1px solid rgba(51, 65, 85, 0.5)" }}>
              <td style={{ padding: "12px", fontWeight: 800, color: idx === 0 ? "#facc15" : "#38bdf8" }}>#{idx + 1}</td>
              <td style={{ padding: "12px", fontWeight: 700 }}>{row.name}</td>
              <td style={{ padding: "12px" }}>{row.solved}</td>
              <td style={{ padding: "12px" }}>{row.submissions}</td>
              <td style={{ padding: "12px", fontWeight: 800, color: "#4ade80" }}>{row.points} {t("home.pts")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {message && <p className="cz-lb-message">{message}</p>}
    </div>
  );
}
