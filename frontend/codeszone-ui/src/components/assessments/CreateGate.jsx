import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import useLanguage from "../../i18n/useLanguage";
import { checkCreateAccess } from "../../services/organizer";
import { ErrorState, LoadingSkeleton } from "./AssessmentUI";

/** Shows its children only after the server confirms the user is an approved organizer. */
export default function CreateGate({ children }) {
  const { t } = useLanguage();
  const [state, setState] = useState("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    checkCreateAccess()
      .then(() => !cancelled && setState("allowed"))
      .catch((err) => !cancelled && setState(err.response?.status === 403 ? "denied" : "error"));
    return () => { cancelled = true; };
  }, [attempt]);

  const retry = useCallback(() => { setState("loading"); setAttempt((n) => n + 1); }, []);

  if (state === "loading") return <LoadingSkeleton />;
  if (state === "error") return <ErrorState onRetry={retry} />;
  if (state === "allowed") return children;
  return (
    <div className="cz-glass-panel cz-as-state">
      <div className="cz-as-state-icon" aria-hidden="true"><ShieldCheck size={34} /></div>
      <h2>{t("org.gateTitle")}</h2>
      <p className="cz-as-muted">{t("org.gateText")}</p>
      <Link className="cz-as-btn primary" to="/assessments/organizer">{t("assess.organizer")}</Link>
    </div>
  );
}
