import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import useLanguage from "../i18n/useLanguage";
import api from "../services/api";
import CameraCheck from "../components/CameraCheck";
import { enterFullscreen, fullscreenSupported, ignoreExamEvents, leaveFullscreen } from "../services/useExamGuard";
import { examCamera, holdCamera, releaseCameraSoon } from "../services/examMedia";
import { formatLeft } from "../services/examTime";
import "../components/assessments/Assessments.css";
import "../components/assessments/Organizer.css";
import "./Exam.css";

function browserOk() {
  try {
    localStorage.setItem("cz-probe", "1");
    localStorage.removeItem("cz-probe");
  } catch {
    return false;
  }
  return window.isSecureContext && typeof window.Worker === "function";
}

/**
 * Opened from the emailed link: /join#token=... No login or account is needed: the secret link signs the candidate
 * in for this exam only (see InvitationService.join). Waiting room, then rules, then system check, then start.
 */
export default function JoinAssessment() {
  const { t } = useLanguage();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const token = new URLSearchParams(hash.slice(1)).get("token") || "";
  const [joined, setJoined] = useState(false);
  const [info, setInfo] = useState(null);
  const [offset, setOffset] = useState(0); // server clock minus this device's clock
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState("waiting"); // waiting | rules | check
  const [accepted, setAccepted] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [reachable, setReachable] = useState(false);
  const [hasCamera, setHasCamera] = useState(null);
  const [cameraReady, setCameraReady] = useState(false);
  const refreshedFor = useRef("");

  const load = useCallback(() => {
    return api.post("/exams/session", { token })
      .then((r) => {
        setInfo(r.data);
        setOffset(new Date(r.data.serverNow).getTime() - Date.now());
        setReachable(true);
        setError("");
      })
      .catch((err) => {
        const status = err.response?.status;
        setReachable(Boolean(err.response));
        if (err.response) setInfo(null);
        setError(err.response?.data?.message || t(status === 401 || status === 403 ? "join.login" : "org.failed"));
      });
  }, [token, t]);

  // The emailed link is the credential. If it cannot be used but someone is logged in normally (e.g. an admin), fall back to that login.
  useEffect(() => {
    if (!token) return;
    api.post("/exams/join", { token })
      .then((r) => {
        sessionStorage.setItem("examToken", r.data.examToken);
        setJoined(true);
      })
      .catch((err) => {
        setReachable(Boolean(err.response));
        setError(err.response?.data?.message || t("org.failed"));
        sessionStorage.removeItem("examToken");
        if (localStorage.getItem("token")) setJoined(true);
      });
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (token && joined) load();
    // runs once per link
  }, [token, joined]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    holdCamera();
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const network = () => setOnline(navigator.onLine);
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    return () => {
      clearInterval(tick);
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
      releaseCameraSoon();
    };
  }, []);

  // keep the status current: every 30 seconds, and at the moment the window opens
  useEffect(() => {
    if (!info) return undefined;
    const poll = setInterval(load, 30000);
    return () => clearInterval(poll);
  }, [info, load]);

  const serverNow = now + offset;
  const untilStart = info ? new Date(info.startsAt).getTime() - serverNow : 0;

  useEffect(() => {
    if (info && info.startProblem === "NOT_STARTED" && untilStart <= 0 && refreshedFor.current !== info.startsAt) {
      refreshedFor.current = info.startsAt;
      load();
    }
  }, [info, untilStart, load]);

  const detectCamera = useCallback(() => {
    if (!navigator.mediaDevices?.enumerateDevices) {
      setHasCamera(false);
      return;
    }
    navigator.mediaDevices.enumerateDevices()
      .then((list) => setHasCamera(list.some((d) => d.kind === "videoinput")))
      .catch(() => setHasCamera(false));
  }, []);

  const openCheck = () => {
    setStep("check");
    detectCamera();
    load();
  };

  if (!token || !joined || !info) {
    return (
      <main className="cz-ex-page">
        <h1 className="cz-as-title">{t("join.title")}</h1>
        {!token && <p role="alert">{t("join.noToken")}</p>}
        {error && <p className="cz-org-error" role="alert">{error}</p>}
        {token && !error && <p>{t("exam.loading")}</p>}
        {token && joined && error && <button type="button" className="cz-as-btn" onClick={load}>{t("exam.retry")}</button>}
        {token && error && <Link className="cz-as-btn primary" to="/login">{t("join.goLogin")}</Link>}
      </main>
    );
  }

  const fullScreenOk = fullscreenSupported() && document.fullscreenEnabled !== false;
  const checks = [
    { key: "browser", ok: browserOk(), required: true },
    { key: "network", ok: online && reachable, required: true },
    { key: "camera", ok: info.requireCamera ? cameraReady : hasCamera === true, required: info.requireCamera },
    { key: "fullscreen", ok: fullScreenOk, required: info.requireFullScreen },
  ];
  const checksPassed = checks.every((c) => c.ok || !c.required);
  const eligible = !info.startProblem;
  const canStart = eligible && info.examStatus === "LIVE" && checksPassed && accepted && step === "check";

  const start = async () => {
    setBusy(true);
    setError("");
    ignoreExamEvents();
    if (info.requireFullScreen && !(await enterFullscreen())) {
      setError(t("exam.fix.fullscreen"));
      setBusy(false);
      return;
    }
    try {
      const r = await api.post("/exams/start", {
        token, rulesAccepted: accepted, cameraReady, fullScreenReady: fullScreenOk,
      });
      holdCamera();
      navigate(`/exam/${r.data.attemptId}`);
    } catch (err) {
      leaveFullscreen();
      await load();
      setError(err.response?.data?.message || t("org.failed"));
      setBusy(false);
    }
  };

  const confirm = () => api.post("/invitations/accept", { token })
    .then(load)
    .catch((err) => setError(err.response?.data?.message || t("org.failed")));

  const when = (value) => new Date(value).toLocaleString();
  const facts = [
    ["exam.assessment", info.title],
    ["exam.organization", info.organization],
    ["exam.candidate", info.candidateName],
    ["exam.date", new Date(info.startsAt).toLocaleDateString()],
    ["exam.startTime", `${new Date(info.startsAt).toLocaleTimeString()} (${t("join.localTime")})`],
    ["exam.endTime", when(info.endsAt)],
    ["exam.duration", t("assess.minutes", { n: info.durationMinutes })],
    ["exam.status", t(`exam.state.${info.examStatus}`)],
    ["exam.attempts", `${info.attemptsUsed} / ${info.maxAttempts}`],
  ];

  return (
    <main className="cz-ex-page">
      <h1 className="cz-as-title">{t(`exam.step.${step}`)}</h1>
      {error && <p className="cz-org-error" role="alert">{error}</p>}

      {info.activeAttemptId ? (
        <div className="cz-glass-panel">
          <p>{t("exam.inProgress")}</p>
          <button type="button" className="cz-as-btn primary" onClick={() => {
            ignoreExamEvents();
            if (info.requireFullScreen) enterFullscreen();
            holdCamera();
            navigate(`/exam/${info.activeAttemptId}`);
          }}>{t("exam.resume")}</button>
        </div>
      ) : step === "waiting" ? (
        <div className="cz-glass-panel">
          <dl className="cz-ex-facts">
            {facts.map(([label, value]) => (
              <React.Fragment key={label}><dt>{t(label)}</dt><dd>{value}</dd></React.Fragment>
            ))}
          </dl>
          {untilStart > 0 && (
            <p className="cz-ex-count" role="timer">{t("exam.startsIn")} <strong>{formatLeft(untilStart)}</strong></p>
          )}
          {info.startProblem && <p role="status">{t(`exam.problem.${info.startProblem}`)}</p>}
          {info.lastSubmittedAt && <p>{t("exam.lastSubmitted", { time: when(info.lastSubmittedAt) })}</p>}
          <div className="cz-ex-actions">
            {!info.accepted && <button type="button" className="cz-as-btn" onClick={confirm}>{t("join.accept")}</button>}
            {(eligible || info.startProblem === "NOT_STARTED") && (
              <button type="button" className="cz-as-btn primary" onClick={() => setStep("rules")}>{t("exam.toRules")}</button>
            )}
          </div>
        </div>
      ) : step === "rules" ? (
        <div className="cz-glass-panel">
          {info.instructions && <p className="cz-af-pre">{info.instructions}</p>}
          <ul>
            <li>{t("exam.rule.time", { n: info.durationMinutes })}</li>
            <li>{t("exam.rule.entry", { time: when(info.entryClosesAt) })}</li>
            <li>{t("exam.rule.marks", { total: info.totalMarks, pass: info.passingMarks })}</li>
            {info.negativeMarking && <li>{t("exam.rule.negative")}</li>}
            <li>{t(info.allowNavigation ? "exam.rule.navigate" : "exam.rule.noNavigate")}</li>
            <li>{t(info.autoSubmit ? "exam.rule.auto" : "exam.rule.expire")}</li>
            {info.requireCamera && <li>{t("exam.rule.camera")}</li>}
            {info.requireFullScreen && <li>{t("exam.rule.fullscreen")}</li>}
            <li>{t("exam.rule.leaving")}</li>
          </ul>
          <label className="cz-ex-check">
            <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
            <span>{t("exam.acceptRules")}</span>
          </label>
          <div className="cz-ex-actions">
            <button type="button" className="cz-as-btn" onClick={() => setStep("waiting")}>{t("exam.back")}</button>
            <button type="button" className="cz-as-btn primary" disabled={!accepted} onClick={openCheck}>{t("exam.toCheck")}</button>
          </div>
        </div>
      ) : (
        <div className="cz-glass-panel">
          <ul className="cz-ex-checks">
            {checks.map((c) => (
              <li key={c.key}>
                <strong>{c.ok ? "✅" : c.required ? "❌" : "ℹ️"} {t(`exam.check.${c.key}`)}</strong>
                {!c.required && <span className="cz-as-muted"> ({t("exam.optional")})</span>}
                {!c.ok && <p>{t(c.required ? `exam.fix.${c.key}` : "exam.notAvailable")}</p>}
              </li>
            ))}
          </ul>
          {info.requireCamera && (
            <>
              <CameraCheck onReadyChange={setCameraReady} streamRef={examCamera} />
              {!cameraReady && <p className="cz-as-muted">{t("exam.cameraHelp")}</p>}
            </>
          )}
          {untilStart > 0 && <p role="timer">{t("exam.startsIn")} <strong>{formatLeft(untilStart)}</strong></p>}
          {info.startProblem && <p role="status">{t(`exam.problem.${info.startProblem}`)}</p>}
          <div className="cz-ex-actions">
            <button type="button" className="cz-as-btn" onClick={() => setStep("rules")}>{t("exam.back")}</button>
            <button type="button" className="cz-as-btn" onClick={() => { detectCamera(); load(); }}>{t("exam.recheck")}</button>
            <button type="button" className="cz-as-btn primary" disabled={!canStart || busy} onClick={start}>{t("exam.start")}</button>
          </div>
        </div>
      )}
    </main>
  );
}
