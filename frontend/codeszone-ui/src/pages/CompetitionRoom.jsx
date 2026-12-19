import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Editor from "@monaco-editor/react";
import { Clock, Trophy, Users } from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import useLightMode from "../services/theme";
import CompetitionLeaderboard from "../components/CompetitionLeaderboard";
import CompetitionRegistrationForm from "../components/CompetitionRegistrationForm";
import FaceCamera from "../components/FaceCamera";
import CameraCheck from "../components/CameraCheck";
import useExamGuard, { enterFullscreen, fullscreenSupported, ignoreExamEvents, leaveFullscreen } from "../services/useExamGuard";
import { errorMessage, formatClock, formatCountdown, formatDateTime, liveStatus } from "../services/competitionUtils";
import { starterFor } from "../services/starterCode";
import "./Home.css"; // shared panel styles (cz-glass-panel)
import "./Competitions.css";

const LANGUAGES = [
  { value: "java", label: "Java" },
  { value: "python", label: "Python" },
  { value: "cpp", label: "C++" },
  { value: "javascript", label: "JavaScript" }
];

const STATUS_KEY = { LIVE: "comp.statusLive", UPCOMING: "comp.statusUpcoming", COMPLETED: "comp.statusCompleted" };
const VIOLATION_KEY = { TAB_SWITCH: "comp.vTab", WINDOW_BLUR: "comp.vBlur", FULLSCREEN_EXIT: "comp.vFullscreen" };
const TIER_NAME = { LOW: "Low", MEDIUM: "Medium", HIGH: "High" };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The code is also kept in this browser, so a refresh never loses what you typed.
const draftKey = (competitionId, lang, problemId) =>
  problemId == null ? `czcomp:${competitionId}:${lang}` : `czcomp:${competitionId}:${problemId}:${lang}`;
function readDraft(competitionId, lang, problemId) {
  try {
    return localStorage.getItem(draftKey(competitionId, lang, problemId));
  } catch {
    return null;
  }
}
function writeDraft(competitionId, lang, value, problemId) {
  try {
    localStorage.setItem(draftKey(competitionId, lang, problemId), value);
  } catch {
    // storage unavailable: the code still works for this session
  }
}

const labelStyle = { fontSize: "11px", letterSpacing: "0.6px", color: "#94a3b8", fontWeight: 700, textTransform: "uppercase", margin: "14px 0 6px" };
const boxStyle = { background: "#1e293b", borderRadius: "8px", padding: "10px 12px", margin: 0, fontSize: "14px", color: "#e2e8f0", whiteSpace: "pre-wrap" };

export default function CompetitionRoom() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t, te } = useLanguage();
  const [lightMode] = useLightMode();

  const [comp, setComp] = useState(null);
  const [offset, setOffset] = useState(0); // server clock - browser clock: the timer follows the SERVER
  const [loadError, setLoadError] = useState("");
  const [, setTick] = useState(0);
  const [board, setBoard] = useState({ rows: [], participantCount: 0 });
  const [mine, setMine] = useState([]);
  const [leftTab, setLeftTab] = useState("problem");
  const [language, setLanguage] = useState("java");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(null); // "run" | "submit" | null
  const [notice, setNotice] = useState("");
  const [result, setResult] = useState(null);
  const [caseResults, setCaseResults] = useState([]);
  const [consoleTab, setConsoleTab] = useState("cases");
  const [selectedCase, setSelectedCase] = useState(0);
  const [selectedResult, setSelectedResult] = useState(0);
  const [activeId, setActiveId] = useState(null); // the problem being worked on (a 3-problem contest has three)

  // registration form + exam mode
  const [showRegister, setShowRegister] = useState(false);
  const [examStarted, setExamStarted] = useState(false); // the participant pressed "Start exam" (full screen)
  const [warning, setWarning] = useState(null); // answer of the server after a violation
  const [fsSupported] = useState(() => fullscreenSupported());

  const loadedProblemRef = useRef(null); // id of the problem whose starter code is already in the editor
  const languageRef = useRef("java");

  // The camera turned on on the "Ready to start?" page. The exam's face tracking reuses it (no second camera
  // request during the exam), and it is switched off here when the exam is over or the page is left.
  const cameraStreamRef = useRef(null);
  const stopCamera = useCallback(() => {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
  }, []);

  // ------------------------------------------------------------------ loading

  const loadDetail = useCallback(async () => {
    try {
      const res = await api.get(`/competitions/${id}`);
      const data = res.data;
      setComp(data);
      setOffset(data.serverNowMs - Date.now());
      setLoadError("");
      if (data.problem && loadedProblemRef.current !== data.problem.id) {
        loadedProblemRef.current = data.problem.id;
        const lang = languageRef.current;
        setActiveId(data.problem.id);
        setCode(readDraft(id, lang, data.problemMode === "TIERED" ? data.problem.id : null) ?? starterFor(data.problem, lang));
      }
    } catch (err) {
      setLoadError(errorMessage(err, t));
    }
  }, [id, t]);

  const loadBoard = useCallback(async () => {
    try {
      const res = await api.get(`/competitions/${id}/leaderboard`);
      setBoard(res.data);
    } catch {
      // keep showing the last leaderboard
    }
  }, [id]);

  const loadMine = useCallback(async () => {
    try {
      const res = await api.get(`/competitions/${id}/my-submissions`);
      setMine(res.data);
    } catch {
      // not important
    }
  }, [id]);

  useEffect(() => {
    loadedProblemRef.current = null;
  }, [id]);

  useEffect(() => {
    loadDetail();
    const refresh = setInterval(loadDetail, 5000);
    return () => clearInterval(refresh);
  }, [loadDetail]);

  useEffect(() => {
    loadBoard();
    const refresh = setInterval(loadBoard, 4000); // the leaderboard updates by itself
    return () => clearInterval(refresh);
  }, [loadBoard]);

  useEffect(() => {
    loadMine();
  }, [loadMine]);

  useEffect(() => {
    const ticker = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(ticker);
  }, []);

  // Leave full screen and switch the camera off when the page is closed.
  useEffect(
    () => () => {
      leaveFullscreen();
      stopCamera();
    },
    [stopCamera]
  );

  // ------------------------------------------------------------------ clock & status

  const nowMs = Date.now() + offset;
  const status = comp ? liveStatus(comp, nowMs) : null;
  const contestLeftMs = comp && comp.endsAtMs ? comp.endsAtMs - nowMs : 0; // until the contest closes for everyone
  // This user's own time: counts down after Start. Before that, it is the time they would get.
  const remainingMs = comp?.deadlineMs
    ? comp.deadlineMs - nowMs
    : Math.min((comp?.durationMinutes || 0) * 60000, contestLeftMs);
  const timeUp =
    status === "LIVE" && !comp.finished && (Boolean(comp.timeUp) || Boolean(comp.deadlineMs && nowMs >= comp.deadlineMs));
  const waitingForStart = Boolean(comp) && status === "UPCOMING" && nowMs >= comp.scheduledStartMs;

  // The moment the start time passes, ask the server every second until it has started the competition.
  useEffect(() => {
    if (!waitingForStart) return undefined;
    const fast = setInterval(loadDetail, 1000);
    return () => clearInterval(fast);
  }, [waitingForStart, loadDetail]);

  // When the clock reaches 0:00, sync once with the server (final leaderboard, winner, problem) and leave full screen.
  useEffect(() => {
    if (status === "COMPLETED") {
      leaveFullscreen();
      loadDetail();
      loadBoard();
    }
  }, [status, loadDetail, loadBoard]);

  // When this user completes the competition or runs out of time: leave exam mode and show their results screen.
  const finished = Boolean(comp?.finished);
  const done = finished || timeUp;
  useEffect(() => {
    if (done) {
      ignoreExamEvents();
      leaveFullscreen();
      setWarning(null);
      loadDetail();
      loadBoard();
    }
  }, [done, loadDetail, loadBoard]);

  // The camera is only needed while the exam can still be taken.
  const examOver = Boolean(comp) && (status === "COMPLETED" || done || Boolean(comp.disqualified));
  useEffect(() => {
    if (examOver) stopCamera();
  }, [examOver, stopCamera]);

  // ------------------------------------------------------------------ exam rules (tab switching)

  const handleViolation = useCallback(
    async (type) => {
      try {
        const res = await api.post(`/competitions/${id}/violation`, { type });
        setWarning({ type, ...res.data });
        if (res.data.disqualified) leaveFullscreen();
        loadDetail();
      } catch {
        // could not reach the server: nothing is counted, the next violation is reported again
      }
    },
    [id, loadDetail]
  );

  const inExam =
    Boolean(comp) && status === "LIVE" && comp.joined && Boolean(comp.problem) && !comp.disqualified && !done && examStarted;

  useExamGuard({ active: inExam, fullscreenRequired: fsSupported, onViolation: handleViolation });

  const [startError, setStartError] = useState("");
  const [cameraReady, setCameraReady] = useState(false); // the camera was turned on on the "Ready to start?" page
  const [confirmFinish, setConfirmFinish] = useState(false); // the "Finish exam?" box (an on-page box: a browser pop-up would count as leaving the exam)
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState("");
  const startExam = async () => {
    setStartError("");
    if (!cameraReady) {
      setStartError("Turn on your camera first.");
      return;
    }
    if (fsSupported) await enterFullscreen(); // must come first: browsers only allow it right after the click
    try {
      await api.post(`/competitions/${id}/begin`); // the server starts this user's timer (only once)
      await loadDetail(); // the problem is sent only after the timer has started
      ignoreExamEvents(2500); // full screen and the editor are still settling: focus changes in these first seconds are not counted
      setExamStarted(true);
    } catch (err) {
      ignoreExamEvents();
      await leaveFullscreen();
      setStartError(errorMessage(err, t));
      loadDetail();
    }
  };

  const returnToExam = async () => {
    if (fsSupported) await enterFullscreen();
    setWarning(null);
  };

  // The participant ends their own exam: the score they have stays, and they cannot submit again.
  const finishExam = async () => {
    setFinishing(true);
    setFinishError("");
    ignoreExamEvents(5000); // we leave full screen on purpose: not a violation
    try {
      await api.post(`/competitions/${id}/finish`);
      setConfirmFinish(false);
      stopCamera();
      await leaveFullscreen();
      await loadDetail(); // shows the results screen
      loadBoard();
      loadMine();
    } catch (err) {
      setFinishError(errorMessage(err, t));
      loadDetail();
    } finally {
      setFinishing(false);
    }
  };

  // ------------------------------------------------------------------ actions

  const goBack = async () => {
    ignoreExamEvents();
    await leaveFullscreen();
    navigate("/home", { state: { tab: "competitions" } });
  };

  const onJoined = () => {
    setShowRegister(false);
    loadDetail();
    loadBoard();
  };

  // A 3-problem contest has several problems; the participant works on one at a time.
  const tiered = comp?.problemMode === "TIERED";
  const problemList = comp?.problems?.length ? comp.problems : comp?.problem ? [comp.problem] : [];
  const current = problemList.find((p) => p.id === activeId) || problemList[0] || null;
  const draftProblemId = tiered && current ? current.id : null;

  const changeLanguage = (lang) => {
    languageRef.current = lang;
    setLanguage(lang);
    if (current) setCode(readDraft(id, lang, draftProblemId) ?? starterFor(current, lang));
  };

  const selectProblem = (problem) => {
    if (!problem || problem.id === current?.id || busy !== null) return;
    setActiveId(problem.id);
    setCode(readDraft(id, language, problem.id) ?? starterFor(problem, language));
    setResult(null);
    setCaseResults([]);
    setNotice("");
    setSelectedCase(0);
    setSelectedResult(0);
  };

  const onCodeChange = (value) => {
    const next = value || "";
    setCode(next);
    writeDraft(id, language, next, draftProblemId);
  };

  // mode "run": sample test cases only, nothing is saved.  mode "submit": all test cases, scored and ranked.
  const execute = async (mode) => {
    setBusy(mode);
    setConsoleTab("result");
    setSelectedResult(0);
    setResult(null);
    setCaseResults([]);
    setNotice(t("details.runningTests"));
    try {
      const res = await api.post(`/competitions/${id}/${mode}`, { problemId: current?.id, language, code });
      const data = res.data;
      setNotice("");
      setResult(data);
      const results = Array.isArray(data.testResults) ? data.testResults : [];
      for (const r of results) {
        await sleep(150);
        setCaseResults((prev) => [...prev, r]);
      }
      if (mode === "submit") {
        loadBoard();
        loadMine();
        loadDetail();
      }
    } catch (err) {
      const body = err.response?.data;
      if (body?.error === "JUDGE_UNAVAILABLE") {
        setNotice(t("details.judgeUnavailable", { reason: body.message }));
      } else {
        setNotice(`❌ ${errorMessage(err, t)}`);
      }
      if (["COMPETITION_ENDED", "DISQUALIFIED", "ALREADY_FINISHED", "TIME_UP"].includes(body?.error)) loadDetail();
    } finally {
      setBusy(null);
    }
  };

  // ------------------------------------------------------------------ render helpers

  if (!comp) {
    return (
      <div className="cz-comp-room">
        <div className="cz-comp-center">
          {loadError ? (
            <div className="cz-comp-state">
              <h2>❌</h2>
              <p>{loadError}</p>
              <button type="button" className="cz-comp-btn" onClick={goBack}>{t("comp.back")}</button>
            </div>
          ) : (
            <div className="cz-comp-empty">{t("app.loading")}</div>
          )}
        </div>
      </div>
    );
  }

  const canTake = status === "LIVE" && comp.joined && !comp.disqualified && !done;
  const workspace = canTake && Boolean(comp.problem);
  const timerClass = status === "LIVE" ? (remainingMs < 60000 ? "danger" : remainingMs < 300000 ? "warn" : "") : "";
  const timerText =
    status === "LIVE"
      ? formatCountdown(remainingMs)
      : status === "COMPLETED"
        ? "00:00"
        : formatCountdown(comp.durationMinutes * 60000);
  const participantCount = board.participantCount || comp.participantCount;
  const sampleCases = current?.testCases || [];
  const solvedIds = new Set(mine.filter((s) => s.status === "ACCEPTED").map((s) => s.problemId));
  const accepted = result?.status === "ACCEPTED";
  const revealDone = result && caseResults.length === (result.testResults || []).length;
  const maxViolations = comp.maxViolations || 3;

  const summary = (r) => {
    if (r.mode === "run") {
      return r.status === "ACCEPTED"
        ? t("details.runPassed", { passed: r.passed, total: r.total })
        : t("details.runFailed", { passed: r.passed, total: r.total });
    }
    if (r.tiered) {
      const head = r.status === "ACCEPTED" ? "✅ Problem solved!" : `❌ ${r.passed}/${r.total} test cases passed.`;
      return `${head} This problem: ${r.problemPoints}/${r.weight} pts. Total score: ${r.bestScore}/100. Problems solved: ${r.solvedCount}/${r.problemCount}. Rank #${r.rank}.`;
    }
    return r.status === "ACCEPTED"
      ? t("comp.submitAccepted", { total: r.total, score: r.score, rank: r.rank })
      : t("comp.submitResult", { score: r.score, passed: r.passed, total: r.total, best: r.bestScore, rank: r.rank });
  };

  const pillStyle = (active) => ({
    background: active ? "#2563eb" : "#1e293b", color: "#fff", border: "none", borderRadius: "8px",
    padding: "6px 14px", fontWeight: 600, fontSize: "13px", cursor: "pointer",
    display: "inline-flex", alignItems: "center", gap: "6px"
  });

  const consoleTabStyle = (active) => ({
    background: "none", border: "none", cursor: "pointer", fontWeight: 600, fontSize: "14px",
    padding: "8px 2px", color: active ? "#fff" : "#94a3b8",
    borderBottom: active ? "2px solid #38bdf8" : "2px solid transparent"
  });

  const renderProblem = (problem) => (
    <>
      <h2 style={{ marginTop: 0 }}>{problem.title}</h2>
      <span style={{ background: "#1e293b", color: problem.difficulty === "EASY" ? "#4ade80" : problem.difficulty === "MEDIUM" ? "#facc15" : "#f87171", padding: "4px 10px", borderRadius: "4px", fontSize: "12px", fontWeight: "bold" }}>
        {te("difficulty", problem.difficulty)}
      </span>
      {problem.topicTags?.length > 0 && (
        <span style={{ marginLeft: "10px", fontSize: "12px", color: "#94a3b8" }}>{problem.topicTags.join(", ")}</span>
      )}
      <p style={{ lineHeight: 1.6, marginTop: "20px", whiteSpace: "pre-line", color: "#cbd5e1" }}>{problem.description}</p>

      <h4>{t("details.sampleTestCases")}</h4>
      {(problem.testCases || []).map((tc, i) => (
        <div key={i} style={{ background: "#1e293b", padding: "12px", borderRadius: "8px", marginBottom: "12px", fontSize: "14px" }}>
          <div><strong>{t("details.input")}</strong> <pre style={{ margin: "4px 0" }}>{tc.input}</pre></div>
          <div><strong>{t("details.expectedOutput")}</strong> <pre style={{ margin: "4px 0" }}>{tc.expectedOutput}</pre></div>
        </div>
      ))}
    </>
  );

  const renderResultDetail = (r) => {
    if (!r.visible) {
      return <div style={{ color: "#94a3b8", fontSize: "13px", marginTop: "14px" }}>{t("details.hiddenCase")}</div>;
    }
    return (
      <>
        <div style={labelStyle}>{t("details.inputLabel")}</div>
        <pre style={boxStyle}>{r.input}</pre>
        <div style={labelStyle}>{t("details.expectedLabel")}</div>
        <pre style={{ ...boxStyle, color: "#4ade80" }}>{r.expectedOutput}</pre>
        <div style={labelStyle}>{t("details.yourOutput")}</div>
        <pre style={{ ...boxStyle, color: r.passed ? "#4ade80" : "#f87171" }}>{r.actualOutput || " "}</pre>
        {r.error && (
          <>
            <div style={labelStyle}>{t("details.errorOutput")}</div>
            <pre style={{ ...boxStyle, color: "#fca5a5", background: "#1f1315", border: "1px solid #7f1d1d" }}>{r.error}</pre>
          </>
        )}
      </>
    );
  };

  const renderMySubmissions = () =>
    mine.length === 0 ? (
      <div className="cz-comp-empty">{t("comp.noSubmissions")}</div>
    ) : (
      <div className="cz-comp-table-wrap">
        <table className="cz-comp-table" style={{ minWidth: 0 }}>
          <thead>
            <tr>
              <th>{t("comp.colTime")}</th>
              {tiered && <th>{t("acomp.colProblem")}</th>}
              <th>{t("home.colLanguage")}</th>
              <th>{t("home.colVerdict")}</th>
              <th>{t("comp.colTests")}</th>
              <th>{t("comp.lbScore")}</th>
            </tr>
          </thead>
          <tbody>
            {mine.map((s) => (
              <tr key={s.id}>
                <td>{formatClock(s.submittedAtMs)}</td>
                {tiered && <td>{s.problemTitle}</td>}
                <td>{s.language}</td>
                <td style={{ fontWeight: 700, color: s.status === "ACCEPTED" ? "#4ade80" : "#f87171" }}>{te("status", s.status)}</td>
                <td>{s.passed}/{s.total}</td>
                <td className="cz-comp-score">{s.score}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );

  const rulesList = (
    <ul className="cz-comp-rule-list">
      <li>{t("comp.rule1", { minutes: comp.durationMinutes })}</li>
      <li>{t("comp.rule2")}</li>
      <li>{t("comp.rule3", { max: maxViolations })}</li>
      <li>{t("comp.rule4", { pass: comp.passScore })}</li>
    </ul>
  );

  // ------------------------------------------------------------------ page

  return (
    <div className="cz-comp-room">
      <div className="cz-comp-room-bar">
        <div className="cz-comp-room-title">
          <button type="button" className="cz-comp-btn ghost small" onClick={goBack}>
            {t("comp.back")}
          </button>
          <Trophy size={20} color="#facc15" />
          <h1>{comp.name}</h1>
          <span className={`cz-comp-badge ${status.toLowerCase()}`}>
            {status === "LIVE" ? "● " : ""}
            {t(STATUS_KEY[status])}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
          {inExam && (
            <span style={{ color: comp.violationCount > 0 ? "#fcd34d" : "#94a3b8", fontSize: "13px", fontWeight: 700 }}>
              ⚠ {t("comp.violations", { count: comp.violationCount || 0, max: maxViolations })}
            </span>
          )}
          <span style={{ color: "#94a3b8", fontSize: "13px", display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <Users size={14} /> {t("comp.participants", { count: participantCount })}
          </span>
          {comp.joined && (
            <span style={{ color: "#cbd5e1", fontSize: "13px" }}>
              {t("comp.yourScore")}: <b style={{ color: "#4ade80" }}>{comp.myScore ?? 0}</b>
            </span>
          )}
          {/* no countdown on the results screen */}
          {status !== "COMPLETED" && !done && (
            <div className={`cz-comp-timer ${timerClass}`} title={t("comp.timeLeft")}>
              <Clock size={18} /> {timerText}
            </div>
          )}
        </div>
      </div>

      {workspace && examStarted ? (
        <div className="cz-comp-room-body">
          {/* ---------- left: problem / leaderboard / my submissions ---------- */}
          <div className="cz-comp-left">
            <div className="cz-comp-left-tabs">
              <button type="button" className={`cz-comp-left-tab ${leftTab === "problem" ? "active" : ""}`} onClick={() => setLeftTab("problem")}>
                {t("comp.tabProblem")}
              </button>
              <button type="button" className={`cz-comp-left-tab ${leftTab === "leaderboard" ? "active" : ""}`} onClick={() => setLeftTab("leaderboard")}>
                {t("comp.tabLeaderboard")}
              </button>
              <button
                type="button"
                className={`cz-comp-left-tab ${leftTab === "mine" ? "active" : ""}`}
                onClick={() => {
                  setLeftTab("mine");
                  loadMine();
                }}
              >
                {t("comp.tabSubmissions")}
              </button>
            </div>
            <div className="cz-comp-left-content">
              {leftTab === "problem" && (
                <>
                  {tiered && (
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px" }}>
                      {problemList.map((p) => (
                        <button key={p.id} type="button" style={pillStyle(current?.id === p.id)} onClick={() => selectProblem(p)}>
                          {solvedIds.has(p.id) ? "✓ " : ""}{TIER_NAME[p.tier] || p.tier} · {p.weight} pts
                        </button>
                      ))}
                    </div>
                  )}
                  {current && renderProblem(current)}
                </>
              )}
              {leftTab === "leaderboard" && (
                <>
                  <div className="cz-comp-live-dot" style={{ marginBottom: "10px" }}>{t("comp.lbLive")}</div>
                  <CompetitionLeaderboard rows={board.rows} meId={comp.myUserId} />
                </>
              )}
              {leftTab === "mine" && renderMySubmissions()}
            </div>
          </div>

          {/* ---------- right: editor + console ---------- */}
          <div className="cz-comp-right">
            <div className="cz-comp-right-bar">
              <select
                value={language}
                onChange={(e) => changeLanguage(e.target.value)}
                style={{ padding: "8px 14px", background: "#0f172a", color: "#fff", border: "1px solid #334155", borderRadius: "6px" }}
              >
                {LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>{l.label}</option>
                ))}
              </select>
              {tiered && (
                <select
                  value={current?.id ?? ""}
                  onChange={(e) => selectProblem(problemList.find((p) => p.id === Number(e.target.value)))}
                  disabled={busy !== null}
                  aria-label="Problem"
                  style={{ padding: "8px 14px", background: "#0f172a", color: "#fff", border: "1px solid #334155", borderRadius: "6px", maxWidth: "260px" }}
                >
                  {problemList.map((p) => (
                    <option key={p.id} value={p.id}>
                      {solvedIds.has(p.id) ? "✓ " : ""}{TIER_NAME[p.tier] || p.tier}: {p.title} ({p.weight} pts)
                    </option>
                  ))}
                </select>
              )}
              <div style={{ display: "flex", gap: "10px" }}>
                <button type="button" className="cz-comp-btn ghost" disabled={busy !== null} onClick={() => execute("run")}>
                  {busy === "run" ? t("details.running") : t("details.run")}
                </button>
                <button
                  type="button"
                  className="cz-comp-btn green"
                  disabled={busy !== null || (current && solvedIds.has(current.id))}
                  title={current && solvedIds.has(current.id) ? "Your final answer is submitted" : undefined}
                  onClick={() => execute("submit")}
                >
                  {busy === "submit" ? t("details.submitting") : current && solvedIds.has(current.id) ? "✓ Submitted" : t("details.submit")}
                </button>
                <button
                  type="button"
                  className="cz-comp-btn danger"
                  disabled={busy !== null}
                  onClick={() => {
                    setFinishError("");
                    setConfirmFinish(true);
                  }}
                >
                  Finish exam
                </button>
              </div>
            </div>

            <div style={{ flex: 1, minHeight: "220px" }}>
              <Editor height="100%" theme={lightMode ? "light" : "vs-dark"} language={language} value={code} onChange={onCodeChange} />
            </div>

            <div style={{ flex: "0 0 38%", minHeight: 0, display: "flex", flexDirection: "column", background: "#050811", borderTop: "1px solid #1e293b" }}>
              <div style={{ display: "flex", gap: "20px", padding: "4px 16px 0", borderBottom: "1px solid #1e293b" }}>
                <button type="button" style={consoleTabStyle(consoleTab === "cases")} onClick={() => setConsoleTab("cases")}>
                  {t("details.tabTestCases")}
                </button>
                <button type="button" style={consoleTabStyle(consoleTab === "result")} onClick={() => setConsoleTab("result")}>
                  {t("details.tabTestResult")}
                </button>
              </div>

              <div style={{ flex: 1, overflowY: "auto", padding: "12px 16px", fontFamily: "monospace" }}>
                {consoleTab === "cases" ? (
                  <>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      {sampleCases.map((_, i) => (
                        <button key={i} type="button" style={pillStyle(selectedCase === i)} onClick={() => setSelectedCase(i)}>
                          {t("details.case")} {i + 1}
                        </button>
                      ))}
                    </div>
                    {sampleCases.length > 0 && (
                      <>
                        <div style={labelStyle}>{t("details.inputLabel")}</div>
                        <pre style={boxStyle}>{(sampleCases[selectedCase] || sampleCases[0]).input}</pre>
                        <div style={labelStyle}>{t("details.expectedLabel")}</div>
                        <pre style={{ ...boxStyle, color: "#4ade80" }}>{(sampleCases[selectedCase] || sampleCases[0]).expectedOutput}</pre>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    {!result && !notice && <div style={{ color: "#94a3b8", fontWeight: 600 }}>{t("comp.consoleHint")}</div>}
                    {notice && (
                      <div style={{ color: notice.startsWith("❌") ? "#f87171" : "#94a3b8", fontWeight: 700, whiteSpace: "pre-wrap" }}>{notice}</div>
                    )}

                    {result?.compileError && (
                      <>
                        <div style={{ color: "#f87171", fontWeight: 700 }}>{t("details.compileErrorTitle")}</div>
                        <div style={{ color: "#94a3b8", fontSize: "13px", margin: "4px 0 10px" }}>{t("details.compileErrorHint")}</div>
                        <pre style={{ ...boxStyle, color: "#fca5a5", background: "#1f1315", border: "1px solid #7f1d1d", overflowX: "auto" }}>
                          {result.compileError}
                        </pre>
                      </>
                    )}

                    {result && (result.compileError ? result.mode === "submit" : revealDone) && (
                      <div style={{ color: accepted ? "#4ade80" : "#f87171", fontWeight: 700, whiteSpace: "pre-wrap", marginTop: result.compileError ? "10px" : 0 }}>
                        {summary(result)}
                      </div>
                    )}

                    {result && !result.compileError && caseResults.length > 0 && (
                      <>
                        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "12px" }}>
                          {caseResults.map((r, i) => (
                            <button key={r.number} type="button" style={pillStyle(selectedResult === i)} onClick={() => setSelectedResult(i)}>
                              <span style={{ color: r.passed ? "#4ade80" : "#f87171" }}>{"\u25cf"}</span>
                              {t("details.case")} {r.number}
                              <span style={{ fontWeight: 400, opacity: 0.8 }}>
                                {r.passed ? t("details.passed") : te("status", r.verdict)} ({r.timeMs} ms)
                              </span>
                            </button>
                          ))}
                        </div>
                        {caseResults[selectedResult] && renderResultDetail(caseResults[selectedResult])}
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="cz-comp-center">
          {/* ---------- exam gate: rules + start button (full screen) ---------- */}
          {canTake && (!examStarted || !comp.problem) && (
            <div className="cz-comp-state warn">
              <Trophy size={40} color="#facc15" />
              <h2>{t("comp.gateTitle")}</h2>
              <div className="cz-comp-bigclock">{formatCountdown(remainingMs)}</div>
              {rulesList}
              <p style={{ fontSize: "13px" }}>{t("comp.closesAt", { time: formatDateTime(comp.endsAtMs) })}</p>
              {startError && <p style={{ color: "#f87171", fontWeight: 700 }}>❌ {startError}</p>}
              {comp.violationCount > 0 && (
                <p style={{ color: "#fcd34d", fontWeight: 700 }}>
                  ⚠ {t("comp.violations", { count: comp.violationCount, max: maxViolations })}
                </p>
              )}
              <CameraCheck streamRef={cameraStreamRef} onReadyChange={setCameraReady} />
              <button type="button" className="cz-comp-btn green" disabled={!cameraReady} onClick={startExam}>
                {fsSupported ? t("comp.startExamFs") : t("comp.startExam")}
              </button>
            </div>
          )}

          {/* ---------- disqualified ---------- */}
          {status === "LIVE" && comp.joined && comp.disqualified && (
            <div className="cz-comp-state danger">
              <h2>🚫 {t("comp.dqTitle")}</h2>
              <p>{t("comp.dqText", { max: maxViolations })}</p>
              <button type="button" className="cz-comp-btn" onClick={goBack}>{t("comp.back")}</button>
            </div>
          )}

          {status === "UPCOMING" && (
            <div className="cz-comp-state">
              <Clock size={40} color="#7dd3fc" />
              <h2>{t("comp.lobbyTitle")}</h2>
              <div className="cz-comp-bigclock">
                {waitingForStart ? t("comp.starting") : formatCountdown(comp.scheduledStartMs - nowMs)}
              </div>
              <p>{comp.description}</p>
              <p style={{ fontSize: "13px" }}>{formatDateTime(comp.scheduledStartMs)} · {t("comp.duration", { minutes: comp.durationMinutes })}</p>
              {comp.joined ? (
                <p style={{ color: "#34d399", fontWeight: 700 }}>{t("comp.joined")} · {t("comp.lobbyText")}</p>
              ) : (
                <button type="button" className="cz-comp-btn green" onClick={() => setShowRegister(true)}>
                  {t("comp.join")}
                </button>
              )}
            </div>
          )}

          {status === "LIVE" && !comp.joined && (
            <div className="cz-comp-state">
              <Trophy size={40} color="#facc15" />
              <h2>{t("comp.notJoinedTitle")}</h2>
              <p>{t("comp.notJoinedText")}</p>
              <p>{t("comp.closesIn", { time: formatCountdown(contestLeftMs) })}</p>
              <button type="button" className="cz-comp-btn green" onClick={() => setShowRegister(true)}>
                {t("comp.join")}
              </button>
            </div>
          )}

          {/* ---------- this user has completed the competition (others may still be playing) ---------- */}
          {status === "LIVE" && done && !comp.disqualified && (
            <div className="cz-comp-state">
              <Trophy size={44} color="#facc15" />
              <h2>{t(finished ? "comp.finishedTitle" : "comp.timeUpTitle")}</h2>
              <p>{t(finished ? "comp.finishedText" : "comp.timeUpText")}</p>
              <p>
                {t("comp.yourScore")}: <b style={{ color: "#4ade80" }}>{comp.myScore ?? 0}</b>
              </p>
              <div style={{ display: "flex", gap: "12px", justifyContent: "center", flexWrap: "wrap" }}>
                {comp.passed && (
                  <button type="button" className="cz-comp-btn green" onClick={() => navigate(`/certificate/${comp.id}`)}>
                    🎓 {t("cert.get")}
                  </button>
                )}
                <button type="button" className="cz-comp-btn" onClick={goBack}>{t("comp.back")}</button>
              </div>
            </div>
          )}

          {status === "COMPLETED" && (
            <div className="cz-comp-state">
              <Trophy size={44} color="#facc15" />
              <h2>{t("comp.endedBanner")}</h2>
              <p style={{ color: "#facc15", fontWeight: 700 }}>
                {comp.winner ? t("comp.winner", { name: comp.winner.username, score: comp.winner.score }) : t("comp.noWinner")}
              </p>
              {comp.joined && (
                <p style={{ marginBottom: comp.passed || comp.disqualified ? "16px" : 0 }}>
                  {t("comp.yourScore")}: <b style={{ color: "#4ade80" }}>{comp.myScore ?? 0}</b>
                </p>
              )}
              {comp.joined && comp.passed && (
                <>
                  <p style={{ color: "#4ade80", fontWeight: 700 }}>🎓 {t("cert.passedText", { pass: comp.passScore })}</p>
                  <button type="button" className="cz-comp-btn green" onClick={() => navigate(`/certificate/${comp.id}`)}>
                    🎓 {t("cert.get")}
                  </button>
                </>
              )}
              {comp.joined && comp.disqualified && <p style={{ color: "#fca5a5", fontWeight: 700 }}>🚫 {t("comp.dqEnded")}</p>}
              {comp.joined && !comp.passed && !comp.disqualified && (
                <p style={{ color: "#94a3b8", marginBottom: 0 }}>{t("cert.notPassedText", { pass: comp.passScore })}</p>
              )}
            </div>
          )}

          {(status === "COMPLETED" || (comp.joined && !canTake)) && (
            <div className="cz-comp-wide">
              <div className="cz-glass-panel" style={{ marginBottom: "22px" }}>
                <h3 style={{ marginTop: 0 }}>🏆 {status === "COMPLETED" ? t("comp.finalLeaderboard") : t("comp.tabLeaderboard")}</h3>
                {status !== "COMPLETED" && <div className="cz-comp-live-dot" style={{ marginBottom: "10px" }}>{t("comp.lbLive")}</div>}
                <CompetitionLeaderboard rows={board.rows} meId={comp.myUserId} />
              </div>

              {status === "COMPLETED" && problemList.length > 0 && (
                <div className="cz-glass-panel">
                  {problemList.map((p) => (
                    <div key={p.id}>{renderProblem(p)}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ---------- live camera face tracking (only while the exam is running) ---------- */}
      {inExam && <FaceCamera streamRef={cameraStreamRef} />}

      {/* ---------- "Finish exam?" confirmation ---------- */}
      {confirmFinish && inExam && (
        <div className="cz-comp-overlay">
          <div className="cz-comp-state warn">
            <h2>Finish the exam?</h2>
            <p>
              Your score now is <b style={{ color: "#4ade80" }}>{comp.myScore ?? 0}</b>/100. Only code you have <b>submitted</b> counts.
              After finishing you cannot submit again and your time stops.
            </p>
            {finishError && <p style={{ color: "#f87171", fontWeight: 700 }}>❌ {finishError}</p>}
            <div style={{ display: "flex", gap: "12px", justifyContent: "center", flexWrap: "wrap" }}>
              <button type="button" className="cz-comp-btn green" disabled={finishing} onClick={finishExam}>
                {finishing ? "Finishing..." : "Yes, finish exam"}
              </button>
              <button type="button" className="cz-comp-btn ghost" disabled={finishing} onClick={() => setConfirmFinish(false)}>
                Keep working
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- exam warning / disqualification overlay ---------- */}
      {warning && !warning.disqualified && inExam && (
        <div className="cz-comp-overlay">
          <div className="cz-comp-state warn">
            <h2>⚠ {t("comp.warnTitle", { count: warning.violationCount, max: warning.maxViolations })}</h2>
            <p>{t("comp.warnLeft", { what: t(VIOLATION_KEY[warning.type] || "comp.vTab") })}</p>
            <p style={{ color: "#fcd34d", fontWeight: 700 }}>{t("comp.warnRemaining", { remaining: warning.remaining })}</p>
            <button type="button" className="cz-comp-btn" onClick={returnToExam}>{t("comp.returnToExam")}</button>
          </div>
        </div>
      )}

      {warning && warning.disqualified && (
        <div className="cz-comp-overlay">
          <div className="cz-comp-state danger">
            <h2>🚫 {t("comp.dqTitle")}</h2>
            <p>{t("comp.dqText", { max: warning.maxViolations })}</p>
            <button type="button" className="cz-comp-btn" onClick={() => { setWarning(null); goBack(); }}>{t("comp.back")}</button>
          </div>
        </div>
      )}

      {showRegister && (
        <CompetitionRegistrationForm competition={comp} onClose={() => setShowRegister(false)} onJoined={onJoined} />
      )}
    </div>
  );
}
