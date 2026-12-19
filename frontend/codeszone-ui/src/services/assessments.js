import { useCallback, useEffect, useState } from "react";
import api from "./api";

// GET /api/assessments/overview returns: { assessments: [], results: [], activity: [] }
//   assessment: { id, title, organization, examDate, durationMinutes, totalQuestions, participants, status }
//               status is DRAFT | SCHEDULED | LIVE | COMPLETED | CANCELLED
//   result:     { id, title, participants, averageScore, date }   (averageScore is a percentage)
//   activity:   { id, message, date }
const EMPTY = { assessments: [], results: [], activity: [] };

function sampleData() {
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString();
  const make = (id, title, status, offset, durationMinutes, totalQuestions, participants) => ({
    id, title, status, durationMinutes, totalQuestions, participants,
    organization: "Sample Organization", examDate: day(offset),
  });
  return {
    assessments: [
      make(1, "Sample: Java Fundamentals", "LIVE", 0, 60, 30, 42),
      make(2, "Sample: Data Structures Screening", "SCHEDULED", 5, 90, 25, 18),
      make(3, "Sample: SQL Basics", "COMPLETED", -7, 45, 20, 35),
      make(4, "Sample: Python Draft", "DRAFT", 14, 30, 10, 0),
    ],
    results: [{ id: 1, title: "Sample: SQL Basics", participants: 35, averageScore: 72, date: day(-7) }],
    activity: [{ id: 1, message: "Sample: Java Fundamentals started", date: day(0) }],
  };
}

// Development only: add ?preview=sample | error | loading to an assessments URL to check each UI state.
function previewMode() {
  if (!import.meta.env.DEV) return null;
  return new URLSearchParams(window.location.search).get("preview");
}

async function fetchAssessments() {
  const preview = previewMode();
  if (preview === "sample") return sampleData();
  if (preview === "error") throw new Error("Preview error");
  if (preview === "loading") return new Promise(() => {});
  const res = await api.get("/assessments/overview");
  return { ...EMPTY, ...res.data };
}

export function useAssessments(onUnauthorized) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ attempt: -1, data: null, error: false });

  useEffect(() => {
    let cancelled = false;
    fetchAssessments()
      .then((data) => {
        if (!cancelled) setResult({ attempt, data, error: false });
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.response?.status === 401) onUnauthorized();
        else setResult({ attempt, data: null, error: true });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, onUnauthorized]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const loading = result.attempt !== attempt;
  return { loading, error: !loading && result.error, data: result.data || EMPTY, retry };
}
