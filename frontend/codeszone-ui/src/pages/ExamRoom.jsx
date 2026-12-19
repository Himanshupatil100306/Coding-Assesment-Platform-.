import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import Editor from "@monaco-editor/react";
import useLanguage from "../i18n/useLanguage";
import api from "../services/api";
import useLightMode from "../services/theme";
import CameraCheck from "../components/CameraCheck";
import CodeConsole from "../components/CodeConsole";
import FaceCamera from "../components/FaceCamera";
import useExamGuard, { enterFullscreen, ignoreExamEvents, leaveFullscreen } from "../services/useExamGuard";
import { cameraLive, examCamera, holdCamera, releaseCameraSoon } from "../services/examMedia";
import { createSaver } from "../services/answerSaver";
import { DEFAULT_CODE } from "../services/starterCode";
import { formatLeft } from "../services/examTime";
import "../components/assessments/Assessments.css";
import "../components/assessments/Organizer.css";
import "./Exam.css";

const FINAL_CODES = ["ALREADY_SUBMITTED", "TIME_UP", "EXAM_CLOSED"];

function readStore(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch {
    return {};
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage unavailable: autosave to the server still works
  }
}

const starter = (q, language) => q.starterCode?.[language] || DEFAULT_CODE[language] || "";

/** The answer shown for a question that has nothing saved yet. */
function initialAnswer(q) {
  const saved = q.answer;
  const language = saved?.language || q.languages?.[0] || null;
  return {
    selected: saved?.selected || [],
    text: saved ? saved.text : q.type === "CODING" ? starter(q, language) : "",
    language,
    submitted: Boolean(saved?.submitted),
  };
}

const payload = (a) => ({ selected: a.selected, text: a.text, language: a.language });

export default function ExamRoom() {
  const { attemptId } = useParams();
  const { t } = useLanguage();
  // candidates who joined from the emailed link have no dashboard, so they go back to the start page
  const dashboardPath = localStorage.getItem("token") ? "/home" : "/";
  const [light] = useLightMode();
  const [exam, setExam] = useState(null);
  const [answers, setAnswers] = useState({});
  const [index, setIndex] = useState(0);
  const [offset, setOffset] = useState(0);
  // the countdown uses the browser's monotonic clock, so changing the computer's date or time has no effect
  const [now, setNow] = useState(() => performance.now());
  const [feedback, setFeedback] = useState(null); // hidden-test result of the last submitted coding answer
  const [custom, setCustom] = useState({});
  const offlineSince = useRef(null);
  const [saveStatus, setSaveStatus] = useState("saved");
  const [error, setError] = useState("");
  const [run, setRun] = useState(null);
  const [running, setRunning] = useState(false); // false | "samples" | "custom"
  const [cooldownUntil, setCooldownUntil] = useState(0); // the server allows one run every 5 seconds
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(""); // "" | final | next
  const [camera, setCamera] = useState(cameraLive());
  const [fullScreen, setFullScreen] = useState(Boolean(document.fullscreenElement));
  const saver = useRef(null);
  const drafts = useRef({}); // code typed per question and language
  const submitting = useRef(false);
  const lastTry = useRef(0);

  const backupKey = `cz-exam-${attemptId}`;
  const draftKey = `cz-exam-code-${attemptId}`;
  const base = `/exams/attempts/${attemptId}`;

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(base);
      setOffset(new Date(data.serverNow).getTime() - performance.now()); // server time minus the monotonic clock
      setError("");
      if (data.status !== "IN_PROGRESS") {
        writeStore(backupKey, {});
        setExam(data);
        return;
      }
      const backup = readStore(backupKey); // typed but not yet confirmed by the server
      const highest = Math.max(0, ...data.questions.map((q) => q.answer?.revision || 0));
      if (!saver.current) {
        if (data.allowNavigation) setIndex(data.currentIndex); // continue where the candidate was
        saver.current = createSaver(async (id, answer, revision) => {
          try {
            await api.put(`${base}/answers/${id}`, { ...answer, revision });
          } catch (err) {
            const code = err.response?.data?.error;
            // a request the server will never accept is dropped; anything else is retried
            if (!FINAL_CODES.includes(code) && code !== "NAVIGATION_LOCKED" && err.response?.status !== 400) throw err;
            setError(err.response.data?.message || "");
            if (FINAL_CODES.includes(code)) load();
          }
          const stored = readStore(backupKey);
          if (JSON.stringify(stored[id]) === JSON.stringify(answer)) {
            delete stored[id];
            writeStore(backupKey, stored);
          }
        }, setSaveStatus, highest + 1);
      }
      drafts.current = readStore(draftKey);
      setAnswers((previous) => {
        const next = {};
        data.questions.forEach((q) => {
          let value = previous[q.id] || initialAnswer(q);
          if (!previous[q.id] && backup[q.id]) {
            value = { ...value, ...backup[q.id], submitted: false };
            saver.current.set(q.id, backup[q.id]);
          }
          next[q.id] = { ...value, submitted: Boolean(q.answer?.submitted) && !backup[q.id] };
        });
        return next;
      });
      setIndex((i) => Math.min(i, data.questions.length - 1));
      setExam(data);
    } catch (err) {
      setError(err.response?.data?.message || t("org.failed"));
      if (err.response?.status === 410) setExam(null);
    }
  }, [base, backupKey, draftKey, t]);

  useEffect(() => {
    holdCamera();
    load();
    const onFullscreen = () => setFullScreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreen);
      saver.current?.flush().catch(() => {});
      // delayed, so React's development double-mount does not drop the camera or full screen
      releaseCameraSoon(leaveFullscreen);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId]);

  const active = exam?.status === "IN_PROGRESS";
  const remaining = active ? new Date(exam.deadline).getTime() - (now + offset) : 0;
  const timeUp = active && remaining <= 0;
  const needCamera = active && exam.requireCamera && !camera;
  const needFullScreen = active && exam.requireFullScreen && !fullScreen;
  const coolLeft = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));

  useEffect(() => {
    if (!active) return undefined;
    const tick = setInterval(() => setNow(performance.now()), 500);
    const autosave = setInterval(() => saver.current?.flush().catch(() => {}), 2000);
    // notices a cancelled exam, or a submission from another tab
    const check = setInterval(load, 60000);
    const warn = (e) => {
      if (saver.current?.size) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      clearInterval(tick);
      clearInterval(autosave);
      clearInterval(check);
      window.removeEventListener("beforeunload", warn);
    };
  }, [active, load]);

  useEffect(() => {
    if (exam && !active) {
      releaseCameraSoon();
      leaveFullscreen();
    }
  }, [exam, active]);

  const report = useCallback((type, durationSeconds) => {
    api.post(`${base}/events`, { type, durationSeconds })
      .then((r) => {
        if (r.data.warn) setError(t(`exam.warn.${type}`, { n: r.data.count }));
      })
      .catch(() => {});
  }, [base, t]);

  useExamGuard({
    active: Boolean(active && !needCamera),
    fullscreenRequired: Boolean(exam?.requireFullScreen),
    onViolation: (type) => report(type),
  });

  // after a lost connection: record it, send what is waiting, then fetch the server's copy and clock
  useEffect(() => {
    if (!active) return undefined;
    const offline = () => {
      offlineSince.current = performance.now();
      setSaveStatus("offline");
    };
    const online = () => {
      if (offlineSince.current !== null) {
        report("CONNECTION_LOST", Math.round((performance.now() - offlineSince.current) / 1000));
        offlineSince.current = null;
      }
      setSaveStatus(saver.current?.size ? "unsaved" : "saved");
      saver.current?.flush().catch(() => {}).finally(load);
    };
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, [active, load, report]);

  const finish = useCallback(async (auto) => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setConfirm("");
    try {
      try {
        await saver.current?.flush();
      } catch (err) {
        if (!auto) throw err; // never submit by hand while something is unsaved
      }
      await api.post(`${base}/submit`);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || t("exam.submitFailed"));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }, [base, load, t]);

  // at the deadline: submit, and retry every 5 seconds while offline (the server also closes the attempt)
  useEffect(() => {
    if (timeUp && Date.now() - lastTry.current > 5000) {
      lastTry.current = Date.now();
      finish(true);
    }
  }, [timeUp, now, finish]);

  if (!exam) {
    return (
      <main className="cz-ex-page">
        <p role={error ? "alert" : "status"} className={error ? "cz-org-error" : ""}>{error || t("exam.loading")}</p>
        {error && <button type="button" className="cz-as-btn" onClick={load}>{t("exam.retry")}</button>}
        <Link className="cz-as-btn" to={dashboardPath}>{t("exam.dashboard")}</Link>
      </main>
    );
  }

  // once the exam is over (submitted by hand, or closed when the time ended) the candidate sees the confirmation page
  if (!active) return <Navigate to={`/exam/${attemptId}/submitted`} replace />;

  const q = exam.questions[index];
  const answer = answers[q.id] || initialAnswer(q);
  const locked = timeUp || busy;

  const change = (patch) => {
    if (locked) return;
    const next = { ...answer, ...patch, submitted: false };
    setAnswers((all) => ({ ...all, [q.id]: next }));
    writeStore(backupKey, { ...readStore(backupKey), [q.id]: payload(next) });
    saver.current.set(q.id, payload(next));
  };

  const type = (value) => {
    const text = value || "";
    if (text === answer.text) return;
    drafts.current[`${q.id}:${answer.language}`] = text;
    writeStore(draftKey, drafts.current);
    change({ text });
  };

  const switchLanguage = (language) => {
    drafts.current[`${q.id}:${answer.language}`] = answer.text;
    writeStore(draftKey, drafts.current);
    change({ language, text: drafts.current[`${q.id}:${language}`] ?? starter(q, language) });
    setRun(null);
  };

  const submitAnswer = async () => {
    setConfirm("");
    setBusy(true);
    setError("");
    try {
      await saver.current.flush();
      setFeedback(null);
      const { data } = await api.post(`${base}/answers/${q.id}/submit`, { ...payload(answer), revision: saver.current.next() });
      if (data.evaluation) setFeedback({ number: q.number, ...data.evaluation });
      setAnswers((all) => ({ ...all, [q.id]: { ...answer, submitted: true } }));
      setRun(null);
      if (!exam.allowNavigation) await load();
      else if (index < exam.questions.length - 1) setIndex(index + 1);
    } catch (err) {
      setError(err.response?.data?.message || t("exam.saveFailed"));
    } finally {
      setBusy(false);
    }
  };

  const runCode = async (customInput) => {
    const custom = customInput !== undefined;
    setRunning(custom ? "custom" : "samples");
    setRun(null);
    setCooldownUntil(performance.now() + 5000);
    try {
      const { data } = await api.post(`${base}/answers/${q.id}/run`, { language: answer.language, code: answer.text, customInput });
      setRun({ id: q.id, ...data });
    } catch (err) {
      setRun({ id: q.id, custom, message: err.response?.data?.message || t("org.failed") });
    } finally {
      setRunning(false);
    }
  };

  const goTo = (n) => {
    api.put(`${base}/position/${exam.questions[n].id}`).catch(() => {});
    setIndex(n);
    setRun(null);
  };

  const choose = (n) => change({
    selected: answer.selected.includes(n) ? answer.selected.filter((i) => i !== n) : [...answer.selected, n].sort((a, b) => a - b),
  });

  if (needCamera) {
    return (
      <main className="cz-ex-page">
        <p className="cz-ex-count" role="timer">{t("exam.timeLeft")} <strong>{formatLeft(remaining)}</strong></p>
        <div className="cz-glass-panel">
          <p>{t("exam.cameraGate")}</p>
          <CameraCheck onReadyChange={setCamera} streamRef={examCamera} />
          <p className="cz-as-muted">{t("exam.cameraHelp")}</p>
        </div>
      </main>
    );
  }

  return (
    <div className="cz-ex-room">
      <header className="cz-ex-bar">
        <strong>{exam.title}</strong>
        <span role="status" className={saveStatus === "failed" ? "cz-org-error" : ""}>{t(`exam.save.${saveStatus}`)}</span>
        <span role="timer" className={remaining < 60000 ? "cz-ex-time low" : "cz-ex-time"}>
          {t("exam.timeLeft")} {formatLeft(remaining)}
        </span>
        <button type="button" className="cz-as-btn primary" disabled={locked} onClick={() => setConfirm("final")}>{t("exam.finish")}</button>
      </header>

      {error && <p className="cz-org-error cz-ex-banner" role="alert">{error}</p>}
      {timeUp && <p className="cz-ex-banner" role="status">{t("exam.timeUp")}</p>}
      {feedback && (
        <p className="cz-glass-panel cz-ex-banner" role="status">
          {t("exam.questionNumber", { n: feedback.number })}{" "}
          {feedback.pending ? t("exam.evalPending") : `${t(`exam.verdict.${feedback.verdict}`)} · ${t("exam.hiddenPassed", { n: feedback.passed, total: feedback.total })}`}
        </p>
      )}

      {confirm && (
        <div className="cz-glass-panel cz-ex-banner" role="alertdialog">
          <p>{confirm === "final" ? t("exam.confirmFinal") : t("exam.confirmNext")}</p>
          <div className="cz-ex-actions">
            <button type="button" className="cz-as-btn" onClick={() => setConfirm("")}>{t("exam.cancel")}</button>
            <button type="button" className="cz-as-btn primary" disabled={busy}
              onClick={() => (confirm === "final" ? finish(false) : submitAnswer())}>{t("exam.confirm")}</button>
          </div>
        </div>
      )}

      <nav className="cz-ex-nav" aria-label={t("exam.questions")}>
        {exam.allowNavigation ? exam.questions.map((item, n) => {
          const a = answers[item.id];
          const mark = a?.submitted ? " done" : a && (a.selected.length || (item.type !== "CODING" && a.text.trim())) ? " some" : "";
          return (
            <button key={item.id} type="button" className={`cz-ex-num${mark}${n === index ? " current" : ""}`}
              aria-current={n === index} onClick={() => goTo(n)}>{n + 1}{a?.submitted ? " ✓" : ""}</button>
          );
        }) : <span>{t("exam.questionOf", { n: q.number, total: exam.total })}</span>}
      </nav>

      {needFullScreen ? (
        <div className="cz-glass-panel cz-ex-banner" role="alert">
          <p>{t("exam.fullscreenGate")}</p>
          <button type="button" className="cz-as-btn primary" onClick={() => { ignoreExamEvents(); enterFullscreen(); }}>
            {t("exam.enterFullscreen")}
          </button>
        </div>
      ) : (
        <div className={q.type === "CODING" ? "cz-ex-body coding" : "cz-ex-body"}>
          <section className="cz-glass-panel cz-ex-question">
            <h2>{q.number}. {q.title}</h2>
            <p className="cz-as-muted">
              {t("exam.marks", { n: q.marks })}{q.negativeMarks ? ` · −${q.negativeMarks}` : ""}
            </p>
            <p className="cz-af-pre">{q.description}</p>
            {q.instructions && <p className="cz-af-pre">{q.instructions}</p>}
            {[["inputFormat", q.inputFormat], ["outputFormat", q.outputFormat], ["constraints", q.constraints],
              ["schema", q.schemaSql], ["snippet", q.codeSnippet]].filter(([, v]) => v).map(([label, v]) => (
              <React.Fragment key={label}><h3>{t(`exam.field.${label}`)}</h3><pre>{v}</pre></React.Fragment>
            ))}
            {q.sampleCases?.map((c, n) => (
              <React.Fragment key={n}>
                <h3>{t("exam.sample", { n: n + 1 })}</h3>
                <pre>{`${t("exam.input")}:\n${c.input}\n\n${t("exam.output")}:\n${c.output}`}</pre>
              </React.Fragment>
            ))}
          </section>

          <section className="cz-ex-answer">
            {q.type === "MCQ" && (
              <fieldset className="cz-glass-panel" disabled={locked}>
                <legend>{t("exam.choose")}</legend>
                {q.options.map((option, n) => (
                  <label key={n} className="cz-ex-check">
                    <input type="checkbox" checked={answer.selected.includes(n)} onChange={() => choose(n)} />
                    <span className="cz-af-pre">{option}</span>
                  </label>
                ))}
              </fieldset>
            )}
            {q.type === "CODING" && (
              <>
                <label className="cz-ex-lang">{t("exam.language")}{" "}
                  <select value={answer.language || ""} disabled={locked} onChange={(e) => switchLanguage(e.target.value)}>
                    {q.languages.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </label>
                <div className="cz-ex-editor">
                  <Editor height="100%" theme={light ? "light" : "vs-dark"} language={answer.language} path={`q${q.id}-${answer.language}`}
                    value={answer.text} onChange={type} options={{ readOnly: locked, minimap: { enabled: false }, automaticLayout: true }} />
                </div>
              </>
            )}
            {q.type !== "MCQ" && q.type !== "CODING" && (
              <textarea className="cz-ex-text" aria-label={t("exam.yourAnswer")} placeholder={t("exam.yourAnswer")}
                maxLength={50000} value={answer.text} readOnly={locked} onChange={(e) => change({ text: e.target.value })} />
            )}

            <div className="cz-ex-actions">
              {exam.allowNavigation && <button type="button" className="cz-as-btn" disabled={index === 0} onClick={() => goTo(index - 1)}>{t("exam.previous")}</button>}
              {exam.allowNavigation && <button type="button" className="cz-as-btn" disabled={index === exam.questions.length - 1} onClick={() => goTo(index + 1)}>{t("exam.next")}</button>}
              {q.type === "CODING" && (
                <button type="button" className="cz-as-btn" disabled={Boolean(running) || locked || coolLeft > 0} onClick={() => runCode()}>
                  {running === "samples" ? t("exam.running") : coolLeft > 0 ? t("cc.waitRun", { n: coolLeft }) : t("exam.run")}
                </button>
              )}
              <button type="button" className="cz-as-btn primary" disabled={locked}
                onClick={() => (!exam.allowNavigation && q.number < exam.total ? setConfirm("next") : submitAnswer())}>
                {t("exam.submitAnswer")}
              </button>
              {answer.submitted && <span role="status">✓ {t("exam.answerSubmitted")}</span>}
            </div>

            {q.type === "CODING" && (
              <CodeConsole key={q.id} samples={q.sampleCases || []} run={run && run.id === q.id ? run : null}
                running={running} locked={locked} coolLeft={coolLeft} custom={custom[q.id] || ""}
                onCustomChange={(value) => setCustom({ ...custom, [q.id]: value })}
                onRunCustom={() => runCode(custom[q.id] || "")} />
            )}
          </section>
        </div>
      )}

      {exam.requireCamera && <FaceCamera streamRef={examCamera} />}
    </div>
  );
}
