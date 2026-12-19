import React, { useEffect, useState } from "react";
import useLanguage from "../i18n/useLanguage";
import "./CodeConsole.css";

/**
 * The run console under the code editor, same layout as the contest room:
 *   Test cases  - the sample cases of the question
 *   Test result - result of "Run code" on the samples, shown case by case with time and output
 *   Custom input - run the program once with your own input
 * It only shows data. The page owns the running state and calls the server.
 */
export default function CodeConsole({ samples, run, running, locked, coolLeft, custom, onCustomChange, onRunCustom }) {
  const { t, te } = useLanguage();
  const [tab, setTab] = useState("cases");
  const [sample, setSample] = useState(0); // sample case shown in "Test cases"
  const [selected, setSelected] = useState(0); // case result shown in "Test result"
  const [shown, setShown] = useState(0); // how many case results are revealed so far

  const results = run && !run.custom && Array.isArray(run.testResults) ? run.testResults : [];

  // go to the tab that shows what was just started
  useEffect(() => {
    if (running) setTab(running === "custom" ? "custom" : "result");
  }, [running]);

  // reveal the case results one after another, like in the contest room
  useEffect(() => {
    setSelected(0);
    setShown(0);
    if (!results.length) return undefined;
    let count = 0;
    const timer = setInterval(() => {
      count += 1;
      setShown(count);
      if (count >= results.length) clearInterval(timer);
    }, 150);
    return () => clearInterval(timer);
    // only when a new run arrives
  }, [run]); // eslint-disable-line react-hooks/exhaustive-deps

  const revealed = results.slice(0, shown);
  const finished = results.length > 0 && shown >= results.length;
  const accepted = run?.status === "ACCEPTED";
  const current = samples[sample] || samples[0];
  const detail = revealed[selected];

  const tabs = [["cases", "details.tabTestCases"], ["result", "details.tabTestResult"], ["custom", "exam.customInput"]];

  return (
    <section className="cz-cc" aria-label={t("details.tabTestResult")}>
      <div className="cz-cc-tabs" role="tablist">
        {tabs.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key}
            className={`cz-cc-tab${tab === key ? " active" : ""}`} onClick={() => setTab(key)}>
            {t(label)}
          </button>
        ))}
      </div>

      <div className="cz-cc-body">
        {tab === "cases" && (samples.length === 0 ? <p className="cz-cc-muted">{t("cc.noSamples")}</p> : (
          <>
            <div className="cz-cc-pills">
              {samples.map((_, i) => (
                <button key={i} type="button" className={`cz-cc-pill${sample === i ? " active" : ""}`} onClick={() => setSample(i)}>
                  {t("details.case")} {i + 1}
                </button>
              ))}
            </div>
            <span className="cz-cc-label">{t("details.inputLabel")}</span>
            <pre className="cz-cc-box">{current.input}</pre>
            <span className="cz-cc-label">{t("details.expectedLabel")}</span>
            <pre className="cz-cc-box good">{current.output}</pre>
          </>
        ))}

        {tab === "result" && (
          <>
            {!run?.compileError && !results.length && !run?.message && !running && !run?.custom && (
              <p className="cz-cc-muted">{t("comp.consoleHint")}</p>
            )}
            {running === "samples" && <p className="cz-cc-muted">{t("details.runningTests")}</p>}
            {run && !run.custom && run.message && <p className="cz-cc-bad" role="alert">{run.message}</p>}
            {run && !run.custom && run.compileError && (
              <>
                <p className="cz-cc-bad">{t("details.compileErrorTitle")}</p>
                <p className="cz-cc-muted">{t("details.compileErrorHint")}</p>
                <pre className="cz-cc-box bad">{run.compileError}</pre>
              </>
            )}
            {finished && (
              <p className={accepted ? "cz-cc-good" : "cz-cc-bad"} role="status">
                {t(accepted ? "details.runPassed" : "details.runFailed", { passed: run.passed, total: run.total })}
              </p>
            )}
            {revealed.length > 0 && (
              <div className="cz-cc-pills">
                {revealed.map((r, i) => (
                  <button key={r.number} type="button" className={`cz-cc-pill${selected === i ? " active" : ""}`} onClick={() => setSelected(i)}>
                    <span style={{ color: r.passed ? "#22c55e" : "#ef4444" }}>{"\u25cf"}</span>
                    {t("details.case")} {r.number}
                    <small>{r.passed ? t("details.passed") : te("status", r.verdict)} ({r.timeMs} ms)</small>
                  </button>
                ))}
              </div>
            )}
            {detail && (detail.visible === false ? <p className="cz-cc-muted">{t("details.hiddenCase")}</p> : (
              <>
                <span className="cz-cc-label">{t("details.inputLabel")}</span>
                <pre className="cz-cc-box">{detail.input}</pre>
                <span className="cz-cc-label">{t("details.expectedLabel")}</span>
                <pre className="cz-cc-box good">{detail.expectedOutput}</pre>
                <span className="cz-cc-label">{t("details.yourOutput")}</span>
                <pre className={`cz-cc-box ${detail.passed ? "good" : "bad"}`}>{detail.actualOutput || " "}</pre>
                {detail.error && (
                  <>
                    <span className="cz-cc-label">{t("details.errorOutput")}</span>
                    <pre className="cz-cc-box bad">{detail.error}</pre>
                  </>
                )}
              </>
            ))}
          </>
        )}

        {tab === "custom" && (
          <>
            <textarea className="cz-ex-text small" aria-label={t("exam.customInput")} maxLength={10000}
              value={custom} onChange={(e) => onCustomChange(e.target.value)} />
            <button type="button" className="cz-as-btn" style={{ marginTop: 8 }}
              disabled={Boolean(running) || locked || coolLeft > 0} onClick={onRunCustom}>
              {running === "custom" ? t("exam.running") : coolLeft > 0 ? t("cc.waitRun", { n: coolLeft }) : t("exam.runCustom")}
            </button>
            {running === "custom" && <p className="cz-cc-muted">{t("details.runningTests")}</p>}
            {run?.custom && (run.message ? <p className="cz-cc-bad" role="alert">{run.message}</p> : (
              <div role="status">
                <p><strong>{t(`exam.verdict.${run.status}`)}</strong>{run.timeMs ? ` · ${run.timeMs} ms` : ""}</p>
                {run.compileError && <pre className="cz-cc-box bad">{run.compileError}</pre>}
                {run.output !== undefined && <pre className="cz-cc-box">{run.output || t("exam.noOutput")}</pre>}
                {run.error && <pre className="cz-cc-box bad">{run.error}</pre>}
              </div>
            ))}
          </>
        )}
      </div>
    </section>
  );
}
