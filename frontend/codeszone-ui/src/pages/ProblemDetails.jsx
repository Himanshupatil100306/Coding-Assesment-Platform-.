import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Editor from "@monaco-editor/react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import useLightMode from "../services/theme";
import usePreferences, { getPreferences } from "../services/preferences";
import ProblemLearnPanel from "../components/ProblemLearnPanel";

// Test cases feed the program through standard input and compare what it prints, so every
// template reads stdin and prints the answer.
const DEFAULT_CODE = {
  java:
    "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // read the input and print the answer\n    }\n}\n",
  python: "import sys\n\ndata = sys.stdin.read().split()\n# read the input and print the answer\n",
  cpp:
    "#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    // read the input and print the answer\n    return 0;\n}\n",
  javascript:
    "const lines = require(\"fs\").readFileSync(0, \"utf8\").split(\"\\n\");\n// read the input and print the answer\n",
  csharp:
    "using System;\n\nclass Program {\n    static void Main() {\n        // read the input with Console.ReadLine() and print the answer\n    }\n}\n",
  rust:
    "use std::io::{self, Read};\n\nfn main() {\n    let mut input = String::new();\n    io::stdin().read_to_string(&mut input).unwrap();\n    // read the input and print the answer\n}\n"
};

// The judge feeds test input through standard input and reads standard output. A starter written in
// the "class Solution { int[] twoSum(...) }" style has no entry point, so it can never run here.
const RUNNABLE = {
  java: /\bvoid\s+main\s*\(/,
  cpp: /\bint\s+main\s*\(/,
  python: /input\s*\(|sys\.stdin/,
  javascript: /readFileSync|readline|process\.stdin/
};

function starterFor(problem, lang) {
  const fromProblem = {
    java: problem.javaStarterCode,
    python: problem.pythonStarterCode,
    cpp: problem.cppStarterCode,
    javascript: problem.javascriptStarterCode
  }[lang];
  const runnable = !RUNNABLE[lang] || RUNNABLE[lang].test(fromProblem || "");
  return fromProblem && runnable ? fromProblem : DEFAULT_CODE[lang] || "";
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default function ProblemDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t, te } = useLanguage();
  const [lightMode] = useLightMode();
  const [prefs] = usePreferences(); // editor settings chosen in Settings
  const [problem, setProblem] = useState(null);
  const [language, setLanguage] = useState(() => getPreferences().defaultLanguage);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(null); // "run" | "submit" | null
  const [notice, setNotice] = useState(""); // progress / error line
  const [result, setResult] = useState(null); // last response from /dashboard/run or /dashboard/submit
  const [caseResults, setCaseResults] = useState([]);
  const [consoleTab, setConsoleTab] = useState("cases"); // "cases" | "result"
  const [selectedCase, setSelectedCase] = useState(0);
  const [selectedResult, setSelectedResult] = useState(0);
  const [leftTab, setLeftTab] = useState("description"); // "description" | "editorial" | "hints" | "submissions"
  // every Run / Submit result of this visit, passed or failed: kept in memory, so leaving the page erases them
  const [attempts, setAttempts] = useState([]);

  // shows the lock icon on the Editorial and Hints tabs; checked again after each submission
  const [learnLocked, setLearnLocked] = useState(false);
  const submittedResult = result?.mode === "submit" ? result : null;

  // every time this page is opened, the server starts a new visit, so Editorial and Hints are locked again
  const [visit, setVisit] = useState({ id: null, ok: false });
  useEffect(() => {
    let active = true;
    setVisit({ id: null, ok: false });
    api.post(`/learn/problems/${id}/visit`)
      .then(() => { if (active) setVisit({ id, ok: true }); })
      .catch(() => { if (active) setVisit({ id, ok: false }); });
    return () => { active = false; };
  }, [id]);
  const visitReady = visit.id === id && visit.ok;

  useEffect(() => {
    if (!visitReady) return undefined; // ask only after the new visit has started
    let active = true;
    api.get(`/learn/problems/${id}`)
      .then((res) => { if (active) setLearnLocked(Boolean(res.data.locked)); })
      .catch(() => { if (active) setLearnLocked(false); });
    return () => { active = false; };
  }, [id, visitReady, submittedResult, leftTab]);

  useEffect(() => {
    setLeftTab("description");
    setAttempts([]);
    api.get(`/problems/${id}`).then((res) => {
      const preferred = getPreferences().defaultLanguage; // every problem opens in the language chosen in Settings
      setProblem(res.data);
      setLanguage(preferred);
      setCode(starterFor(res.data, preferred));
    });
  }, [id]);

  const handleLanguageChange = (lang) => {
    setLanguage(lang);
    if (problem) setCode(starterFor(problem, lang));
  };

  // puts the starter code of the selected language back; asks first, so work is not lost by a wrong click
  const resetCode = () => {
    if (!problem) return;
    const starter = starterFor(problem, language);
    if (code !== starter && !window.confirm("Reset your code to the starter code? Your current code will be replaced.")) return;
    setCode(starter);
  };

  // mode "run": compile + run the sample test cases only (nothing is saved)
  // mode "submit": compile + run every test case (hidden ones too) and save the submission
  const execute = async (mode) => {
    setBusy(mode);
    setConsoleTab("result");
    setSelectedResult(0);
    setResult(null);
    setCaseResults([]);
    setNotice(t("details.runningTests"));
    try {
      const res = await api.post(mode === "run" ? "/dashboard/run" : "/dashboard/submit", {
        problemId: id,
        language,
        code
      });
      const data = res.data;
      if (data.kind === "NO_TEST_CASES") {
        setNotice(t("details.noSamples"));
        return;
      }
      setNotice("");
      setResult(data);
      setAttempts((prev) => [
        ...prev,
        {
          mode,
          status: data.status,
          executed: Array.isArray(data.testResults) ? data.testResults.length : 0,
          passed: data.passed || 0,
          total: data.total || 0,
          ms: data.executionTimeMs
        }
      ]);
      // Reveal the test cases one by one (a compilation error has none and shows straight away).
      const results = Array.isArray(data.testResults) ? data.testResults : [];
      for (const r of results) {
        await sleep(250);
        setCaseResults((prev) => [...prev, r]);
      }
    } catch (err) {
      const status = err.response?.status;
      const body = err.response?.data;
      if (status === 401 || status === 403) setNotice(t("details.loginRequired"));
      else if (status === 503) setNotice(t("details.judgeUnavailable", { reason: body?.message || "" }));
      else if (body?.error === "EMPTY_CODE") setNotice(t("details.emptyCode"));
      else setNotice(t("details.submissionError"));
    } finally {
      setBusy(null);
    }
  };

  if (!problem) return <div style={{ padding: "30px", color: "#fff" }}>{t("app.loading")}</div>;

  const visibleCases = (problem.testCases || []).filter((tc) => tc.visible);

  const revealDone = result && caseResults.length === (result.testResults || []).length;
  const accepted = result?.status === "ACCEPTED";

  const summary = (r) => {
    if (r.mode === "run") {
      return r.status === "ACCEPTED"
        ? t("details.runPassed", { passed: r.passed, total: r.total })
        : t("details.runFailed", { passed: r.passed, total: r.total });
    }
    return r.status === "ACCEPTED"
      ? t("details.accepted", { total: r.total, ms: r.executionTimeMs })
      : t("details.failedAt", { status: te("status", r.status), n: r.failedAt });
  };

  // the "Submissions" tab: every Run / Submit of this visit; passed ones in green, failed ones in red
  const renderAttempts = () => {
    const passedCount = attempts.filter((a) => a.status === "ACCEPTED").length;
    const runs = attempts.filter((a) => a.mode === "run").length;
    const card = { background: "#111827", border: "1px solid #1e293b", borderRadius: "10px", padding: "12px 16px", marginBottom: "12px", fontSize: "14px" };
    return (
      <div>
        <div style={card}>
          <strong>Attempts: {attempts.length}</strong>
          <div style={{ color: "#94a3b8", marginTop: "6px" }}>
            <span style={{ color: "#4ade80" }}>Passed: {passedCount}</span> ·{" "}
            <span style={{ color: "#f87171" }}>Failed: {attempts.length - passedCount}</span> · Run: {runs} · Submit: {attempts.length - runs}
          </div>
        </div>
        {attempts.length === 0 && <p style={{ color: "#94a3b8" }}>No attempts yet. Click Run or Submit.</p>}
        {attempts
          .map((a, i) => {
            const ok = a.status === "ACCEPTED";
            return (
              <div key={i} style={{ ...card, borderColor: ok ? "#166534" : "#1e293b" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "10px" }}>
                  <strong>Attempt {i + 1} ({a.mode === "run" ? "Run" : "Submit"})</strong>
                  <strong style={{ color: ok ? "#4ade80" : "#f87171" }}>{ok ? "✓ " : ""}{te("status", a.status)}</strong>
                </div>
                <div style={{ color: ok ? "#86efac" : "#94a3b8", marginTop: "6px" }}>
                  {ok
                    ? `All test cases passed: ${a.passed}/${a.total}${a.ms != null ? ` · ${a.ms} ms` : ""}`
                    : `Test cases executed: ${a.executed}/${a.total} · Passed: ${a.passed}/${a.total}`}
                </div>
              </div>
            );
          })
          .reverse()}
      </div>
    );
  };

  const tabStyle = (active) => ({
    background: "none", border: "none", cursor: "pointer", fontWeight: 600, fontSize: "14px",
    padding: "8px 2px", color: active ? "#fff" : "#94a3b8",
    borderBottom: active ? "2px solid #38bdf8" : "2px solid transparent"
  });

  const pillStyle = (active) => ({
    background: active ? "#2563eb" : "#1e293b", color: "#fff", border: "none", borderRadius: "8px",
    padding: "6px 14px", fontWeight: 600, fontSize: "13px", cursor: "pointer",
    display: "inline-flex", alignItems: "center", gap: "6px"
  });

  const buttonStyle = (kind) => ({
    fontWeight: "bold", border: kind === "run" ? "1px solid #38bdf8" : "none", padding: "9px 22px",
    borderRadius: "999px", cursor: busy ? "not-allowed" : "pointer", opacity: busy && busy !== kind ? 0.6 : 1,
    color: "#fff",
    background: kind === "run" ? "transparent" : "linear-gradient(90deg, #10b981, #059669)"
  });

  const labelStyle = { fontSize: "11px", letterSpacing: "0.6px", color: "#94a3b8", fontWeight: 700, textTransform: "uppercase", margin: "14px 0 6px" };
  const boxStyle = { background: "#1e293b", borderRadius: "8px", padding: "10px 12px", margin: 0, fontSize: "14px", color: "#e2e8f0", whiteSpace: "pre-wrap" };

  // Input / Expected Output for one sample test case (Test Cases tab)
  const renderCaseDetail = (tc) => (
    <>
      <div style={labelStyle}>{t("details.inputLabel")}</div>
      <pre style={boxStyle}>{tc.input}</pre>
      <div style={labelStyle}>{t("details.expectedLabel")}</div>
      <pre style={{ ...boxStyle, color: "#4ade80" }}>{tc.expectedOutput}</pre>
    </>
  );

  // Details of one judged test case (Test Result tab). Hidden cases never include their data.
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

  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1.3fr", height: "100vh", background: "#090d16", color: "#fff" }}>
      <div style={{ padding: "24px", overflowY: "auto", borderRight: "1px solid #1e293b" }}>
        <button
          onClick={() => navigate("/home", { state: { tab: "problems" } })}
          style={{ background: "#1e293b", color: "#38bdf8", border: "1px solid #334155", padding: "6px 14px", borderRadius: "999px", cursor: "pointer", marginBottom: "16px", fontWeight: 600 }}
        >
          ← Back to Problems
        </button>
        <div style={{ display: "flex", gap: "20px", borderBottom: "1px solid #1e293b", marginBottom: "18px" }}>
          {[
            ["description", "learn.description"],
            ["editorial", "learn.editorial"],
            ["hints", "learn.hints"],
            ["submissions", null]
          ].map(([key, labelKey]) => (
            <button key={key} type="button" style={tabStyle(leftTab === key)} onClick={() => setLeftTab(key)}>
              {labelKey ? t(labelKey) : "Submissions"}{learnLocked && (key === "editorial" || key === "hints") ? " 🔒" : ""}
            </button>
          ))}
        </div>
        {(leftTab === "description" || leftTab === "submissions" || !learnLocked) && <h2 style={{ marginTop: 0 }}>{problem.title}</h2>}
        {leftTab === "submissions" ? (
          renderAttempts()
        ) : leftTab !== "description" ? (
          visitReady ? (
            <ProblemLearnPanel problemId={id} tab={leftTab} refreshKey={submittedResult} />
          ) : (
            <p style={{ color: "#94a3b8" }}>{t(visit.id === id ? "learn.loadFailed" : "learn.loading")}</p>
          )
        ) : (
          <>
        <span style={{ background: "#1e293b", color: "#4ade80", padding: "4px 10px", borderRadius: "4px", fontSize: "12px", fontWeight: "bold" }}>
          {te("difficulty", problem.difficulty)}
        </span>
        <p style={{ lineHeight: "1.6", marginTop: "20px", whiteSpace: "pre-line", color: "#cbd5e1" }}>{problem.description}</p>

        <h4>{t("details.sampleTestCases")}</h4>
        {visibleCases.map((tc, i) => (
          <div key={i} style={{ background: "#1e293b", padding: "12px", borderRadius: "8px", marginBottom: "12px", fontSize: "14px" }}>
            <div><strong>{t("details.input")}</strong> <pre style={{ margin: "4px 0" }}>{tc.input}</pre></div>
            <div><strong>{t("details.expectedOutput")}</strong> <pre style={{ margin: "4px 0" }}>{tc.expectedOutput}</pre></div>
          </div>
        ))}
          </>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ padding: "12px 20px", background: "#1e293b", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <select
            value={language} onChange={(e) => handleLanguageChange(e.target.value)}
            style={{ padding: "8px 14px", background: "#0f172a", color: "#fff", border: "1px solid #334155", borderRadius: "6px" }}
          >
            <option value="python">Python</option>
            <option value="java">Java</option>
            <option value="cpp">C++</option>
            <option value="javascript">JavaScript</option>
            <option value="csharp">C#</option>
            <option value="rust">Rust</option>
          </select>

          <div style={{ display: "flex", gap: "10px" }}>
            <button
              type="button"
              onClick={resetCode}
              disabled={busy !== null}
              style={{ ...buttonStyle("run"), opacity: busy ? 0.6 : 1 }}
            >
              ↺ Reset
            </button>
            <button type="button" onClick={() => execute("run")} disabled={busy !== null} style={buttonStyle("run")}>
              {busy === "run" ? t("details.running") : t("details.run")}
            </button>
            <button type="button" onClick={() => execute("submit")} disabled={busy !== null} style={buttonStyle("submit")}>
              {busy === "submit" ? t("details.submitting") : t("details.submit")}
            </button>
          </div>
        </div>

        <Editor
          height="55vh"
          theme={(prefs.editorTheme === "auto" ? lightMode : prefs.editorTheme === "light") ? "light" : "vs-dark"}
          language={language}
          value={code}
          onChange={(val) => setCode(val || "")}
          options={{
            fontSize: prefs.fontSize,
            wordWrap: prefs.wordWrap ? "on" : "off",
            minimap: { enabled: prefs.minimap },
            scrollBeyondLastLine: false,
          }}
        />

        {/* Console: "Test Cases" (samples) and "Test Result" (after Run or Submit) */}
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", background: "#050811", borderTop: "1px solid #1e293b" }}>
          <div style={{ display: "flex", gap: "20px", padding: "4px 16px 0", borderBottom: "1px solid #1e293b" }}>
            <button type="button" style={tabStyle(consoleTab === "cases")} onClick={() => setConsoleTab("cases")}>
              {t("details.tabTestCases")}
            </button>
            <button type="button" style={tabStyle(consoleTab === "result")} onClick={() => setConsoleTab("result")}>
              {t("details.tabTestResult")}
            </button>
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: "12px 16px", fontFamily: "monospace" }}>
            {consoleTab === "cases" ? (
              <>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {visibleCases.map((_, i) => (
                    <button key={i} type="button" style={pillStyle(selectedCase === i)} onClick={() => setSelectedCase(i)}>
                      {t("details.case")} {i + 1}
                    </button>
                  ))}
                </div>
                {visibleCases.length > 0 && renderCaseDetail(visibleCases[selectedCase] || visibleCases[0])}
              </>
            ) : (
              <>
                {!result && !notice && (
                  <div style={{ color: "#94a3b8", fontWeight: 600 }}>{t("details.consoleHint")}</div>
                )}
                {notice && (
                  <div style={{ color: notice.startsWith("❌") ? "#f87171" : "#94a3b8", fontWeight: 700, whiteSpace: "pre-wrap" }}>
                    {notice}
                  </div>
                )}

                {result?.compileError ? (
                  <>
                    <div style={{ color: "#f87171", fontWeight: 700 }}>{t("details.compileErrorTitle")}</div>
                    <div style={{ color: "#94a3b8", fontSize: "13px", margin: "4px 0 10px" }}>{t("details.compileErrorHint")}</div>
                    <pre style={{ ...boxStyle, color: "#fca5a5", background: "#1f1315", border: "1px solid #7f1d1d", overflowX: "auto" }}>
                      {result.compileError}
                    </pre>
                  </>
                ) : (
                  result && (
                    <>
                      {revealDone && (
                        <div style={{ color: accepted ? "#4ade80" : "#f87171", fontWeight: 700, whiteSpace: "pre-wrap" }}>
                          {summary(result)}
                        </div>
                      )}
                      {caseResults.length > 0 && (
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
                      )}
                      {caseResults[selectedResult] && renderResultDetail(caseResults[selectedResult])}
                    </>
                  )
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
