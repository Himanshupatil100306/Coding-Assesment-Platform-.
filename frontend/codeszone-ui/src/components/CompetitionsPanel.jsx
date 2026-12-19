import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Trophy, Users, Clock, CalendarClock, CalendarCheck, PlayCircle } from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import CompetitionRegistrationForm from "./CompetitionRegistrationForm";
import { formatCountdown, formatDateTime, liveStatus } from "../services/competitionUtils";
import "../pages/Competitions.css";
import "./CompetitionsPanel.css";
import "./ContestsOverview.css";

const STATUS_KEY = { LIVE: "comp.statusLive", UPCOMING: "comp.statusUpcoming", COMPLETED: "comp.statusCompleted" };

// The "Competitions" tab of the user dashboard: live, upcoming and completed competitions.
export default function CompetitionsPanel() {
  const navigate = useNavigate();
  const { t } = useLanguage();

  const [items, setItems] = useState([]);
  const [offset, setOffset] = useState(0); // server clock - browser clock, so countdowns follow the SERVER
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null); // { type: "error" | "ok", text }
  const [tab, setTab] = useState(null); // null = pick automatically (live first)
  const [registering, setRegistering] = useState(null); // competition whose registration form is open
  const [gb, setGb] = useState({ rows: [], totalParticipants: 0 }); // global ranking (Leaderboard tab)
  const [gbLoading, setGbLoading] = useState(true);
  const [, setTick] = useState(0);

  let myId = null;
  try {
    myId = JSON.parse(localStorage.getItem("user") || "null")?.id ?? null;
  } catch {
    myId = null;
  }

  let isAdmin = false;
  try {
    isAdmin = JSON.parse(localStorage.getItem("user") || "null")?.role === "ADMIN";
  } catch {
    isAdmin = false;
  }

  const load = useCallback(async () => {
    try {
      const res = await api.get("/competitions");
      setItems(res.data.competitions || []);
      setOffset(res.data.serverNowMs - Date.now());
      setNotice((n) => (n?.type === "error" && n.text === "load" ? null : n));
    } catch {
      setNotice({ type: "error", text: "load" });
    } finally {
      setLoading(false);
    }
  }, []);

  // first load + refresh every 5 s (picks up competitions that just started or ended)
  useEffect(() => {
    load();
    const refresh = setInterval(load, 5000);
    return () => clearInterval(refresh);
  }, [load]);

  // one-second ticker for the countdowns
  useEffect(() => {
    const ticker = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(ticker);
  }, []);

  const now = Date.now() + offset;
  // A competition this user has completed is shown as completed for them, even while others are still playing.
  const withStatus = items.map((c) => {
    const serverStatus = liveStatus(c, now);
    const timeUp = !c.finished && (Boolean(c.timeUp) || Boolean(c.deadlineMs && now >= c.deadlineMs));
    return { ...c, serverStatus, timeUp, live: c.finished || timeUp ? "COMPLETED" : serverStatus };
  });
  const counts = {
    LIVE: withStatus.filter((c) => c.live === "LIVE").length,
    UPCOMING: withStatus.filter((c) => c.live === "UPCOMING").length,
    COMPLETED: withStatus.filter((c) => c.live === "COMPLETED").length
  };
  const activeTab = tab || (counts.LIVE > 0 ? "LIVE" : counts.UPCOMING > 0 ? "UPCOMING" : counts.COMPLETED > 0 ? "COMPLETED" : "LIVE");

  // Leaderboard tab: one global ranking (total score + contests attended), refreshed while the tab is open.
  useEffect(() => {
    if (activeTab !== "LEADERBOARD") return undefined;
    let cancelled = false;
    const loadGlobal = async () => {
      try {
        const res = await api.get("/competitions/global-leaderboard");
        if (!cancelled) setGb({ rows: res.data.rows || [], totalParticipants: res.data.totalParticipants || 0 });
      } catch {
        // keep showing the last ranking
      } finally {
        if (!cancelled) setGbLoading(false);
      }
    };
    loadGlobal();
    const refresh = setInterval(loadGlobal, 5000);
    return () => {
      cancelled = true;
      clearInterval(refresh);
    };
  }, [activeTab]);

  // newest first for completed ones, soonest first for the others
  const visible = withStatus
    .filter((c) => c.live === activeTab)
    .sort((a, b) => (activeTab === "COMPLETED" ? b.scheduledStartMs - a.scheduledStartMs : a.scheduledStartMs - b.scheduledStartMs));

  // Joining always goes through the registration form first.
  const join = (c) => {
    setNotice(null);
    setRegistering(c);
  };

  const onJoined = async () => {
    const c = registering;
    setRegistering(null);
    await load();
    if (c && c.live === "LIVE") navigate(`/competitions/${c.id}`);
  };

  const tabs = [
    { key: "LIVE", label: t("comp.tabLive") },
    { key: "UPCOMING", label: t("comp.tabUpcoming") },
    { key: "COMPLETED", label: t("comp.tabCompleted") },
    { key: "LEADERBOARD", label: t("comp.tabLeaderboard") }
  ];

  // Summary cards, in the same style as the Assessments overview
  const stats = [
    { tone: "purple", icon: Trophy, label: "Total Contests", value: items.length, sub: "On CodeZone" },
    { tone: "teal", icon: PlayCircle, label: "Live Contests", value: counts.LIVE, sub: "Running right now" },
    { tone: "amber", icon: CalendarClock, label: "Upcoming Contests", value: counts.UPCOMING, sub: "Scheduled to start" },
    { tone: "blue", icon: Users, label: "Total Entries", value: items.reduce((sum, c) => sum + (c.participantCount || 0), 0), sub: "Across all contests" }
  ];

  return (
    <div className="cz-comp-panel cz-ct">
      <div className="cz-ct-head">
        <h2>{t("comp.title")}</h2>
        <p>{t("comp.subtitle")}</p>
      </div>

      <section className="cz-stats-grid">
        {stats.map(({ tone, icon: Icon, label, value, sub }) => (
          <div className={`cz-stat-card ${tone}`} key={tone}>
            <div className="cz-stat-top">
              <div className="cz-stat-icon"><Icon size={22} aria-hidden="true" /></div>
              <div>
                <div className="cz-ct-label">{label}</div>
                <div className="cz-stat-value">{loading ? "–" : value}</div>
              </div>
            </div>
            <div className="cz-stat-sub">{sub}</div>
          </div>
        ))}
      </section>

      <div className="cz-glass-panel cz-ct-section">
      <h3 className="cz-ct-title">Contests</h3>
      <div className="cz-comp-tabs">
        {tabs.map((tb) => (
          <button
            key={tb.key}
            type="button"
            className={`cz-comp-tab ${activeTab === tb.key ? "active" : ""}`}
            onClick={() => setTab(tb.key)}
          >
            {tb.label} {tb.key !== "LEADERBOARD" && <span className="cz-comp-count">{counts[tb.key]}</span>}
          </button>
        ))}
      </div>

      {notice && (
        <div className={`cz-comp-notice ${notice.type}`}>
          {notice.text === "load" ? t("comp.loadFailed") : `❌ ${notice.text}`}
        </div>
      )}

      {loading ? (
        <div className="cz-comp-empty">{t("comp.loading")}</div>
      ) : activeTab === "LEADERBOARD" ? (
        <div>
          <h3 style={{ margin: "0 0 2px" }}>Global Ranking</h3>
          <p className="cz-comp-sub" style={{ margin: "0 0 12px" }}>Total Participants: {gb.totalParticipants}</p>
          {gbLoading ? (
            <div className="cz-comp-empty">{t("comp.loading")}</div>
          ) : gb.rows.length === 0 ? (
            <div className="cz-comp-empty">{t("comp.lbEmpty")}</div>
          ) : (
            <div className="cz-comp-table-wrap">
              <table className="cz-comp-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Name</th>
                    <th style={{ textAlign: "right" }}>Attended</th>
                    <th style={{ textAlign: "right" }}>Score</th>
                  </tr>
                </thead>
                <tbody>
                  {gb.rows.map((r) => {
                    const podium = r.score > 0 && r.rank <= 3 ? ["gold", "silver", "bronze"][r.rank - 1] : "";
                    const isMe = myId != null && r.userId === myId;
                    return (
                      <tr key={r.userId} className={`${podium} ${isMe ? "me" : ""}`.trim()}>
                        <td className="cz-comp-rank">
                          {podium ? `${["🥇", "🥈", "🥉"][r.rank - 1]} ` : ""}#{r.rank}
                        </td>
                        <td style={{ fontWeight: 700 }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "10px" }}>
                            <span
                              style={{
                                width: 32, height: 32, borderRadius: "50%", background: "#2563eb", color: "#fff",
                                display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 700
                              }}
                            >
                              {(r.name || "?").charAt(0).toUpperCase()}
                            </span>
                            {r.name}
                            {isMe && <span style={{ color: "#7dd3fc", fontSize: "12px" }}>{t("comp.you")}</span>}
                          </span>
                        </td>
                        <td style={{ textAlign: "right" }}>{r.attended}</td>
                        <td className="cz-comp-score" style={{ textAlign: "right" }}>{r.score}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : visible.length === 0 ? (
        <div className="cz-comp-empty">{t("comp.empty")}</div>
      ) : (
        <div className="cz-comp-grid">
          {visible.map((c) => {
            const status = c.live;
            return (
              <div key={c.id} className={`cz-comp-card ${status.toLowerCase()}`}>
                <div className="cz-comp-card-head">
                  <h3>{c.name}</h3>
                  <span className={`cz-comp-badge ${status.toLowerCase()}`}>
                    ● {t(STATUS_KEY[status])}
                  </span>
                </div>

                <p className="cz-comp-desc">{c.description}</p>

                <dl className="cz-ct-facts">
                  <div><dt><CalendarClock size={13} /> Starts</dt><dd>{formatDateTime(c.scheduledStartMs)}</dd></div>
                  <div><dt><CalendarCheck size={13} /> Ends</dt><dd>{formatDateTime(c.scheduledEndMs)}</dd></div>
                  <div><dt><Clock size={13} /> Duration</dt><dd>{c.durationMinutes} min</dd></div>
                  <div><dt><Users size={13} /> Participants</dt><dd>{c.participantCount}</dd></div>
                </dl>

                {status === "UPCOMING" && (
                  <div className="cz-comp-clock">
                    {c.scheduledStartMs <= now
                      ? t("comp.starting")
                      : t("comp.startsIn", { time: formatCountdown(c.scheduledStartMs - now) })}
                  </div>
                )}
                {status === "LIVE" && (
                  <div className="cz-comp-clock">{t("comp.endsIn", { time: formatCountdown(c.endsAtMs - now) })}</div>
                )}
                {status === "COMPLETED" && (
                  <div className="cz-comp-winner">
                    {c.serverStatus !== "COMPLETED"
                      ? t(c.timeUp ? "comp.timeUpTitle" : "comp.finishedTitle")
                      : c.winner
                        ? t("comp.winner", { name: c.winner.username, score: c.winner.score })
                        : t("comp.noWinner")}
                  </div>
                )}

                <div className="cz-comp-actions">
                  {status === "COMPLETED" && (
                    <button type="button" className="cz-comp-btn" onClick={() => navigate(`/competitions/${c.id}`)}>
                      {t("comp.viewResults")}
                    </button>
                  )}

                  {status === "COMPLETED" && c.passed && (
                    <button type="button" className="cz-comp-btn green" onClick={() => navigate(`/certificate/${c.id}`)}>
                      🎓 {t("cert.get")}
                    </button>
                  )}

                  {status === "COMPLETED" && c.joined && c.disqualified && (
                    <span className="cz-comp-badge dq" style={{ alignSelf: "center" }}>{t("comp.disqualifiedBadge")}</span>
                  )}

                  {status !== "COMPLETED" && !c.joined && (
                    <button
                      type="button"
                      className="cz-comp-btn green"
                      disabled={isAdmin}
                      title={isAdmin ? t("comp.err.ADMIN_CANNOT_JOIN") : undefined}
                      onClick={() => join(c)}
                    >
                      {t("comp.join")}
                    </button>
                  )}

                  {status !== "COMPLETED" && c.joined && (
                    <>
                      <span className="cz-comp-badge live" style={{ alignSelf: "center" }}>{t("comp.joined")}</span>
                      <button
                        type="button"
                        className="cz-comp-btn"
                        disabled={status !== "LIVE"}
                        onClick={() => navigate(`/competitions/${c.id}`)}
                      >
                        {t("comp.enter")}
                      </button>
                    </>
                  )}

                  {status === "UPCOMING" && c.joined && (
                    <button type="button" className="cz-comp-btn ghost" onClick={() => navigate(`/competitions/${c.id}`)}>
                      {t("comp.openLobby")}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      </div>

      {registering && (
        <CompetitionRegistrationForm competition={registering} onClose={() => setRegistering(null)} onJoined={onJoined} />
      )}
    </div>
  );
}
