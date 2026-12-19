import React, { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import useLanguage from "../i18n/useLanguage";
import api from "../services/api";
import "../components/assessments/Assessments.css";
import "../components/assessments/Organizer.css";
import "./Exam.css";
import "./ExamSubmitted.css";

/**
 * The page a candidate lands on after submitting the exam (by hand or when the time ends).
 * It only shows facts the server reports. If the attempt is still running, it sends the candidate back to the exam.
 */
export default function ExamSubmitted() {
  const { attemptId } = useParams();
  const { t } = useLanguage();
  const [exam, setExam] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api.get(`/exams/attempts/${attemptId}`)
      .then(({ data }) => {
        if (!cancelled) setExam(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.response?.data?.message || t("org.failed"));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId]);

  // this page must not be reachable for an exam that is still going on
  if (exam?.status === "IN_PROGRESS") return <Navigate to={`/exam/${attemptId}`} replace />;

  return (
    <main className="cz-ex-page">
      <div className="cz-glass-panel cz-ex-done" role="status">
        <div className="cz-ex-done-icon" aria-hidden="true">{"\u2713"}</div>
        <h1 className="cz-as-title">{t("exam.successTitle")}</h1>
        <p>{t("exam.successNote")}</p>

        {error && <p className="cz-org-error" role="alert">{error}</p>}
        {exam && (
          <dl className="cz-ex-done-facts">
            {exam.title && <div><dt>{t("exam.successExam")}</dt><dd>{exam.title}</dd></div>}
            {exam.submittedAt && <div><dt>{t("exam.successWhen")}</dt><dd>{new Date(exam.submittedAt).toLocaleString()}</dd></div>}
            {exam.submitType && <div><dt>{t("exam.successHow")}</dt><dd>{t(`exam.type.${exam.submitType}`)}</dd></div>}
            {exam.total !== undefined && <div><dt>{t("exam.successAnswered")}</dt><dd>{exam.answered} / {exam.total}</dd></div>}
          </dl>
        )}
        {exam && <p className="cz-as-muted">{t("exam.reference", { id: exam.attemptId })}</p>}
      </div>
    </main>
  );
}
