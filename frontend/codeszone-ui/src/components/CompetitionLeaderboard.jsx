import React from "react";
import useLanguage from "../i18n/useLanguage";
import { formatClock, formatElapsed } from "../services/competitionUtils";
import "../pages/Competitions.css";

const MEDALS = ["🥇", "🥈", "🥉"];
const PODIUM_CLASS = ["gold", "silver", "bronze"];

/**
 * Leaderboard of one competition. The server already sorted the rows (higher score first, earlier
 * submission wins a tie); the first three get gold / silver / bronze highlighting.
 */
export default function CompetitionLeaderboard({ rows, meId = null, showEmail = false }) {
  const { t } = useLanguage();

  if (!rows || rows.length === 0) {
    return <div className="cz-comp-empty">{t("comp.lbEmpty")}</div>;
  }

  return (
    <div className="cz-comp-table-wrap">
      <table className="cz-comp-table">
        <thead>
          <tr>
            <th>{t("comp.lbRank")}</th>
            <th>{t("comp.lbUser")}</th>
            {showEmail && <th>{t("acomp.colEmail")}</th>}
            <th>{t("comp.lbScore")}</th>
            <th>{t("comp.lbTime")}</th>
            <th>{t("comp.lbSolved")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const podium = !r.disqualified && r.score > 0 && r.rank <= 3 ? PODIUM_CLASS[r.rank - 1] : "";
            const isMe = meId != null && r.userId === meId;
            return (
              <tr key={r.userId} className={`${r.disqualified ? "dq" : podium} ${isMe ? "me" : ""}`.trim()}>
                <td className="cz-comp-rank">
                  {r.disqualified ? "—" : `${podium ? `${MEDALS[r.rank - 1]} ` : ""}#${r.rank}`}
                </td>
                <td style={{ fontWeight: 700 }}>
                  {r.username} {isMe && <span style={{ color: "#7dd3fc", fontSize: "12px" }}>{t("comp.you")}</span>}
                  {r.disqualified && <span className="cz-comp-badge dq" style={{ marginLeft: "8px" }}>{t("comp.disqualifiedBadge")}</span>}
                </td>
                {showEmail && <td style={{ color: "#94a3b8", fontSize: "13px" }}>{r.email}</td>}
                <td className="cz-comp-score">{r.score}</td>
                <td>
                  {r.submittedAtMs ? (
                    <>
                      {formatClock(r.submittedAtMs)}
                      <span className="cz-comp-subtext">
                        {t("comp.fromStart", { time: formatElapsed(r.timeTakenSeconds) })}
                      </span>
                    </>
                  ) : (
                    <span style={{ color: "#64748b" }}>—</span>
                  )}
                </td>
                <td>{r.problemsSolved}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
