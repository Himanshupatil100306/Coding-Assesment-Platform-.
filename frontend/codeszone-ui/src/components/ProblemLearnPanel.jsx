import React, { useEffect, useState } from "react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";

const cardStyle = { background: "#111827", border: "1px solid #1e293b", borderRadius: "10px", padding: "14px 16px", marginBottom: "12px" };
const textStyle = { whiteSpace: "pre-wrap", lineHeight: 1.6, color: "#cbd5e1", margin: "8px 0 0" };
const mutedStyle = { color: "#94a3b8" };

/** The "Editorial" and "Hints" tabs of the problem-solving page. */
export default function ProblemLearnPanel({ problemId, tab, refreshKey }) {
  const { t } = useLanguage();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [shown, setShown] = useState(0); // number of hints revealed so far

  useEffect(() => {
    let active = true;
    setError(false);
    api.get(`/learn/problems/${problemId}`)
      .then((res) => { if (active) setData(res.data); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [problemId, refreshKey]); // reloads after each submission, so the tab unlocks by itself

  useEffect(() => {
    setData(null);
    setShown(0);
  }, [problemId]);

  if (error) return <p style={{ color: "#f87171" }}>{t("learn.loadFailed")}</p>;
  if (!data) return <p style={mutedStyle}>{t("learn.loading")}</p>;
  if (data.locked) {
    const isHints = tab === "hints";
    const name = isHints ? "Hints" : "Editorial";
    const byAttempts = data.reason === "ATTEMPTS";
    return (
      <div>
        <h2 style={{ margin: "0 0 6px", color: "#14b8a6" }}>{name}</h2>
        <p style={{ ...mutedStyle, margin: "0 0 18px", fontSize: "14px" }}>
          {isHints ? "Get small clues to help you solve the problem." : "Understand the approach and algorithm behind the solution."}
        </p>
        <div style={{ ...cardStyle, borderRadius: "14px", padding: "32px 24px", textAlign: "center" }}>
          <div style={{ width: "54px", height: "54px", margin: "0 auto 14px", borderRadius: "50%", background: "rgba(245, 158, 11, 0.12)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "22px" }}>
            🔒
          </div>
          <h3 style={{ margin: "0 0 12px", color: "#f59e0b" }}>{name} Locked</h3>
          <p style={{ ...mutedStyle, maxWidth: "340px", margin: "0 auto", lineHeight: 1.7, fontSize: "14px" }}>
            {byAttempts
              ? `${name} ${isHints ? "unlock" : "unlocks"} after ${data.attemptsNeeded} failed submissions. Your failed attempts: ${data.attempts}`
              : t("learn.locked")}
          </p>
          {byAttempts && (
            <p style={{ ...mutedStyle, margin: "16px 0 0", fontSize: "14px" }}>
              Submit your solution to this problem to unlock its {name.toLowerCase()}.
            </p>
          )}
        </div>
      </div>
    );
  }

  if (tab === "hints") {
    const hints = data.hints || [];
    if (hints.length === 0) return <p style={mutedStyle}>{t("learn.noHints")}</p>;
    return (
      <div>
        {hints.slice(0, shown).map((h, i) => (
          <div key={h.id} style={cardStyle}>
            <strong style={{ color: "#fde68a" }}>{t("learn.hintN", { n: i + 1 })}</strong>
            <p style={textStyle}>{h.content}</p>
          </div>
        ))}
        {shown < hints.length && (
          <button
            type="button"
            onClick={() => setShown(shown + 1)}
            style={{ background: "transparent", color: "#fde68a", border: "1px solid #ca8a04", borderRadius: "999px", padding: "9px 18px", fontWeight: 700, cursor: "pointer" }}
          >
            {t("learn.showHint", { n: shown + 1, total: hints.length })}
          </button>
        )}
      </div>
    );
  }

  const e = data.editorial;
  if (!e) return <p style={mutedStyle}>{t("learn.noEditorial")}</p>;

  const section = (labelKey, value) => value ? (
    <div style={cardStyle}>
      <strong>{t(labelKey)}</strong>
      <p style={textStyle}>{value}</p>
    </div>
  ) : null;

  return (
    <div>
      {section("learn.approach", e.approach)}
      {section("learn.algorithm", e.algorithm)}
      {section("learn.time", e.timeComplexity)}
      {section("learn.space", e.spaceComplexity)}
      {e.solutionCode && (
        <div style={cardStyle}>
          <strong>{t("learn.solution")}</strong>
          <pre style={{ background: "#050811", borderRadius: "8px", padding: "12px", overflowX: "auto", fontSize: "13px", color: "#e2e8f0" }}>{e.solutionCode}</pre>
        </div>
      )}
    </div>
  );
}
