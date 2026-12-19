import React, { useCallback, useEffect, useState } from "react";
import { Eye, Pencil, Play, Plus, RefreshCw, Trash2, Trophy } from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import CompetitionLeaderboard from "./CompetitionLeaderboard";
import AdminContestForm from "./AdminContestForm";
import { errorMessage, formatClock, formatDateTime, formatElapsed, liveStatus } from "../services/competitionUtils";
import "../pages/Competitions.css";

const STATUS_KEY = { LIVE: "comp.statusLive", UPCOMING: "comp.statusUpcoming", COMPLETED: "comp.statusCompleted" };

// What the "Problem" column shows: the picked problem, the 3-problem set, or the size of the random pool.
const problemLabel = (c, t) => {
  if (c.problemMode === "TIERED") return `3-problem set (${(c.tiers || []).map((x) => x.weight).join(" / ")} pts)`;
  return c.selectedProblem ? c.selectedProblem.title : t("acomp.randomAtStart", { count: (c.problemPool || []).length });
};

// "Manage Competitions" tab of the admin dashboard.
export default function AdminCompetitions() {
  const { t, te } = useLanguage();

  const [view, setView] = useState("list"); // list | form | detail
  const [items, setItems] = useState([]);
  const [offset, setOffset] = useState(0);
  const [notice, setNotice] = useState(null); // { type: "ok" | "error", text }
  const [, setTick] = useState(0);

  // form
  const [editing, setEditing] = useState(null); // competition being edited, null = creating a new one

  // detail
  const [detailId, setDetailId] = useState(null);
  const [detail, setDetail] = useState(null); // summary + leaderboard rows + winner
  const [participants, setParticipants] = useState([]);
  const [subs, setSubs] = useState([]);
  const [detailTab, setDetailTab] = useState("participants");
  const [openCode, setOpenCode] = useState(null);

  const now = Date.now() + offset;

  // ------------------------------------------------------------------ loading

  const loadList = useCallback(async () => {
    try {
      const res = await api.get("/admin/competitions");
      setItems(res.data.competitions || []);
      setOffset(res.data.serverNowMs - Date.now());
    } catch (err) {
      setNotice({ type: "error", text: errorMessage(err, t) });
    }
  }, [t]);

  const loadDetail = useCallback(
    async (id) => {
      try {
        const [results, parts, submissions] = await Promise.all([
          api.get(`/admin/competitions/${id}/results`),
          api.get(`/admin/competitions/${id}/participants`),
          api.get(`/admin/competitions/${id}/submissions`)
        ]);
        setDetail(results.data);
        setParticipants(parts.data);
        setSubs(submissions.data);
      } catch (err) {
        setNotice({ type: "error", text: errorMessage(err, t) });
      }
    },
    [t]
  );

  // list view: refresh every 5 s so statuses and participant counts stay current
  useEffect(() => {
    if (view !== "list") return undefined;
    loadList();
    const refresh = setInterval(loadList, 5000);
    return () => clearInterval(refresh);
  }, [view, loadList]);

  // detail view: refresh every 5 s (live scores and submissions)
  useEffect(() => {
    if (view !== "detail" || detailId == null) return undefined;
    loadDetail(detailId);
    const refresh = setInterval(() => loadDetail(detailId), 5000);
    return () => clearInterval(refresh);
  }, [view, detailId, loadDetail]);

  useEffect(() => {
    const ticker = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(ticker);
  }, []);

  // ------------------------------------------------------------------ form

  const openCreate = () => {
    setEditing(null);
    setNotice(null);
    setView("form");
  };

  const openEdit = (c) => {
    setEditing(c);
    setNotice(null);
    setView("form");
  };

  const onSaved = async (what) => {
    setView("list");
    await loadList();
    setNotice({ type: "ok", text: what === "updated" ? t("acomp.updated") : t("acomp.created") });
  };

  // ------------------------------------------------------------------ list / detail actions

  const remove = async (c) => {
    if (!window.confirm(t("acomp.confirmDelete"))) return;
    try {
      await api.delete(`/admin/competitions/${c.id}`);
      setView("list");
      setDetailId(null);
      await loadList();
      setNotice({ type: "ok", text: t("acomp.deleted") });
    } catch (err) {
      setNotice({ type: "error", text: errorMessage(err, t) });
    }
  };

  const startNow = async (c) => {
    if (!window.confirm(t("acomp.confirmStart"))) return;
    try {
      await api.post(`/admin/competitions/${c.id}/start`);
      await loadList();
      if (view === "detail") await loadDetail(c.id);
      setNotice({ type: "ok", text: t("acomp.started") });
    } catch (err) {
      setNotice({ type: "error", text: errorMessage(err, t) });
    }
  };

  const openDetail = (c) => {
    setDetail(null);
    setParticipants([]);
    setSubs([]);
    setOpenCode(null);
    setDetailTab("participants");
    setNotice(null);
    setDetailId(c.id);
    setView("detail");
  };

  const backToList = () => {
    setView("list");
    setDetailId(null);
    setNotice(null);
  };

  const noticeBox = notice && (
    <div className={`cz-comp-notice ${notice.type}`}>{notice.type === "error" ? `❌ ${notice.text}` : notice.text}</div>
  );

  // ------------------------------------------------------------------ views

  if (view === "form") {
    return <AdminContestForm editing={editing} onCancel={() => setView("list")} onSaved={onSaved} />;
  }

  if (view === "detail") {
    const base = items.find((c) => c.id === detailId);
    const c = detail || base;
    if (!c) {
      return (
        <div className="cz-glass-panel">
          <button type="button" className="cz-comp-btn ghost small" onClick={backToList}>
            {t("acomp.back")}
          </button>
          {noticeBox}
          <div className="cz-comp-empty">{t("comp.loading")}</div>
        </div>
      );
    }
    const status = liveStatus(c, now);

    return (
      <div className="cz-glass-panel">
        <div className="cz-comp-head">
          <div>
            <button type="button" className="cz-comp-btn ghost small" onClick={backToList} style={{ marginBottom: "10px" }}>
              {t("acomp.back")}
            </button>
            <h2>
              <Trophy size={24} color="#facc15" /> {c.name}{" "}
              <span className={`cz-comp-badge ${status.toLowerCase()}`}>{t(STATUS_KEY[status])}</span>
            </h2>
            {c.description && <p className="cz-comp-sub">{c.description}</p>}
          </div>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button type="button" className="cz-comp-btn ghost small" onClick={() => loadDetail(c.id)}>
              <RefreshCw size={13} style={{ verticalAlign: "-2px" }} /> {t("acomp.refresh")}
            </button>
            {status === "UPCOMING" && (
              <button type="button" className="cz-comp-btn green small" onClick={() => startNow(c)}>
                <Play size={13} style={{ verticalAlign: "-2px" }} /> {t("acomp.start")}
              </button>
            )}
            <button type="button" className="cz-comp-btn amber small" onClick={() => openEdit(c)}>
              <Pencil size={13} style={{ verticalAlign: "-2px" }} /> {t("acomp.edit")}
            </button>
            <button type="button" className="cz-comp-btn danger small" onClick={() => remove(c)}>
              <Trash2 size={13} style={{ verticalAlign: "-2px" }} /> {t("acomp.delete")}
            </button>
          </div>
        </div>

        {noticeBox}

        <div className="cz-comp-stats">
          <div className="cz-comp-stat"><span>{t("acomp.colStart")}</span><b style={{ fontSize: "15px" }}>{formatDateTime(c.scheduledStartMs)}</b></div>
          <div className="cz-comp-stat"><span>{t("acomp.colEnd")}</span><b style={{ fontSize: "15px" }}>{formatDateTime(c.scheduledEndMs)}</b></div>
          <div className="cz-comp-stat"><span>{t("acomp.colDuration")}</span><b>{t("comp.duration", { minutes: c.durationMinutes })}</b></div>
          <div className="cz-comp-stat"><span>{t("acomp.passScore")}</span><b>{c.passScore}</b></div>
          <div className="cz-comp-stat"><span>{t("acomp.participants")}</span><b>{participants.length || c.participantCount}</b></div>
          <div className="cz-comp-stat"><span>{t("acomp.submissions")}</span><b>{subs.length || c.submissionCount}</b></div>
          <div className="cz-comp-stat">
            <span>{t("acomp.problemUsed")}</span>
            <b style={{ fontSize: "15px" }}>{problemLabel(c, t)}</b>
            {c.problemMode === "TIERED" &&
              (c.tiers || []).map((x) => (
                <span key={x.tier} className="cz-comp-subtext">{x.tier}: {x.title} ({x.weight} pts)</span>
              ))}
          </div>
          {status === "COMPLETED" && (
            <div className="cz-comp-stat">
              <span>{t("acomp.winner")}</span>
              <b style={{ fontSize: "15px", color: "#facc15" }}>
                {c.winner ? `🏆 ${c.winner.username} (${c.winner.score})` : t("comp.noWinner")}
              </b>
            </div>
          )}
        </div>

        <div className="cz-comp-tabs">
          {[
            ["participants", t("acomp.participants")],
            ["submissions", t("acomp.submissions")],
            ["results", t("acomp.results")]
          ].map(([key, label]) => (
            <button key={key} type="button" className={`cz-comp-tab ${detailTab === key ? "active" : ""}`} onClick={() => setDetailTab(key)}>
              {label}
            </button>
          ))}
        </div>

        {detailTab === "participants" &&
          (participants.length === 0 ? (
            <div className="cz-comp-empty">{t("comp.lbEmpty")}</div>
          ) : (
            <div className="cz-comp-table-wrap">
              <table className="cz-comp-table" style={{ minWidth: "1000px" }}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{t("comp.lbUser")}</th>
                    <th>{t("acomp.colFullName")}</th>
                    <th>{t("acomp.colCollege")}</th>
                    <th>{t("acomp.colDegree")}</th>
                    <th>{t("acomp.colEmail")}</th>
                    <th>{t("acomp.colJoined")}</th>
                    <th>{t("comp.lbScore")}</th>
                    <th>{t("acomp.colViolations")}</th>
                    <th>{t("acomp.colStatus")}</th>
                  </tr>
                </thead>
                <tbody>
                  {participants.map((p, i) => (
                    <tr key={p.userId} className={p.disqualified ? "dq" : ""}>
                      <td>{i + 1}</td>
                      <td style={{ fontWeight: 700 }}>{p.username}</td>
                      <td>{p.fullName}</td>
                      <td>{p.collegeName || "-"}</td>
                      <td>{p.degree || "-"}</td>
                      <td style={{ color: "#94a3b8" }}>{p.email}</td>
                      <td>{formatDateTime(p.joinedAtMs)}</td>
                      <td className="cz-comp-score">{p.score}</td>
                      <td style={{ color: p.violationCount > 0 ? "#fcd34d" : "inherit", fontWeight: 700 }}>{p.violationCount}</td>
                      <td>
                        {p.disqualified ? (
                          <span className="cz-comp-badge dq">{t("comp.disqualifiedBadge")}</span>
                        ) : status === "COMPLETED" ? (
                          <span className={`cz-comp-badge ${p.passed ? "live" : "completed"}`}>{p.passed ? t("acomp.passed") : t("acomp.notPassed")}</span>
                        ) : (
                          <span style={{ color: "#64748b" }}>—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {detailTab === "submissions" &&
          (subs.length === 0 ? (
            <div className="cz-comp-empty">{t("acomp.noSubmissions")}</div>
          ) : (
            <div className="cz-comp-table-wrap">
              <table className="cz-comp-table">
                <thead>
                  <tr>
                    <th>{t("comp.colTime")}</th>
                    <th>{t("comp.lbUser")}</th>
                    <th>{t("acomp.colProblem")}</th>
                    <th>{t("home.colLanguage")}</th>
                    <th>{t("home.colVerdict")}</th>
                    <th>{t("comp.colTests")}</th>
                    <th>{t("comp.lbScore")}</th>
                    <th>{t("acomp.colCode")}</th>
                  </tr>
                </thead>
                <tbody>
                  {subs.map((s) => (
                    <tr key={s.id}>
                      <td>
                        {formatClock(s.submittedAtMs)}
                        {c.startedAtMs && (
                          <span className="cz-comp-subtext">
                            {t("comp.fromStart", { time: formatElapsed(Math.max(0, Math.floor((s.submittedAtMs - c.startedAtMs) / 1000))) })}
                          </span>
                        )}
                      </td>
                      <td style={{ fontWeight: 700 }}>{s.username}<span className="cz-comp-subtext">{s.email}</span></td>
                      <td>{s.problemTitle || "-"}</td>
                      <td>{s.language}</td>
                      <td style={{ fontWeight: 700, color: s.status === "ACCEPTED" ? "#4ade80" : "#f87171" }}>{te("status", s.status)}</td>
                      <td>{s.passed}/{s.total}</td>
                      <td className="cz-comp-score">{s.score}</td>
                      <td>
                        <button type="button" className="cz-comp-btn ghost small" onClick={() => setOpenCode(openCode === s.id ? null : s.id)}>
                          {openCode === s.id ? t("acomp.hideCode") : t("acomp.showCode")}
                        </button>
                        {openCode === s.id && <pre className="cz-comp-code">{s.code}</pre>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {detailTab === "results" && (
          <>
            {status === "COMPLETED" ? (
              <div className="cz-comp-notice ok" style={{ color: "#facc15" }}>
                {c.winner
                  ? `🏆 ${t("comp.winner", { name: c.winner.username, score: c.winner.score })}`
                  : t("comp.noWinner")}
              </div>
            ) : (
              <div className="cz-comp-notice">{t("acomp.notFinished")}</div>
            )}
            <CompetitionLeaderboard rows={detail?.rows || []} showEmail />
          </>
        )}
      </div>
    );
  }

  // ---------- list ----------
  const decorated = items.map((c) => ({ ...c, live: liveStatus(c, now) }));

  return (
    <div className="cz-glass-panel">
      <div className="cz-comp-head">
        <div>
          <h2>
            <Trophy size={26} color="#facc15" /> {t("acomp.title")} ({items.length})
          </h2>
          <p className="cz-comp-sub">{t("acomp.subtitle")}</p>
        </div>
        <button type="button" className="cz-comp-btn" onClick={openCreate}>
          <Plus size={14} style={{ verticalAlign: "-2px" }} /> {t("acomp.create")}
        </button>
      </div>

      {noticeBox}

      {decorated.length === 0 ? (
        <div className="cz-comp-empty">{t("acomp.noCompetitions")}</div>
      ) : (
        <div className="cz-comp-table-wrap">
          <table className="cz-comp-table" style={{ minWidth: "860px" }}>
            <thead>
              <tr>
                <th>{t("acomp.colName")}</th>
                <th>{t("acomp.colStatus")}</th>
                <th>{t("acomp.colStart")}</th>
                <th>{t("acomp.colEnd")}</th>
                <th>{t("acomp.colDuration")}</th>
                <th>{t("acomp.participants")}</th>
                <th>{t("acomp.colProblem")}</th>
                <th>{t("home.colAction")}</th>
              </tr>
            </thead>
            <tbody>
              {decorated.map((c) => (
                <tr key={c.id}>
                  <td style={{ fontWeight: 700 }}>
                    {c.name}
                    {c.live === "COMPLETED" && c.winner && <span className="cz-comp-subtext" style={{ color: "#facc15" }}>🏆 {c.winner.username} ({c.winner.score})</span>}
                  </td>
                  <td><span className={`cz-comp-badge ${c.live.toLowerCase()}`}>{t(STATUS_KEY[c.live])}</span></td>
                  <td>{formatDateTime(c.scheduledStartMs)}</td>
                  <td>{formatDateTime(c.scheduledEndMs)}</td>
                  <td>{t("comp.duration", { minutes: c.durationMinutes })}</td>
                  <td>{c.participantCount}</td>
                  <td style={{ color: "#94a3b8", fontSize: "13px" }}>{problemLabel(c, t)}</td>
                  <td>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <button type="button" className="cz-comp-btn small" onClick={() => openDetail(c)}>
                        <Eye size={13} style={{ verticalAlign: "-2px" }} /> {t("acomp.view")}
                      </button>
                      {c.live === "UPCOMING" && (
                        <button type="button" className="cz-comp-btn green small" onClick={() => startNow(c)}>
                          <Play size={13} style={{ verticalAlign: "-2px" }} /> {t("acomp.start")}
                        </button>
                      )}
                      <button type="button" className="cz-comp-btn amber small" onClick={() => openEdit(c)}>
                        <Pencil size={13} style={{ verticalAlign: "-2px" }} /> {t("acomp.edit")}
                      </button>
                      <button type="button" className="cz-comp-btn danger small" onClick={() => remove(c)}>
                        <Trash2 size={13} style={{ verticalAlign: "-2px" }} /> {t("acomp.delete")}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
