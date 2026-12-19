import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { GraduationCap } from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import CertificateView from "../components/CertificateView";
import { errorMessage } from "../services/competitionUtils";
import "./Home.css";
import "./Competitions.css";

// The logged-in participant's own certificate. The server only issues it after the competition has ended,
// when the participant reached the pass score and was not disqualified.
export default function CertificatePage() {
  const { competitionId } = useParams();
  const navigate = useNavigate();
  const { t } = useLanguage();

  const [cert, setCert] = useState(null);
  const [failure, setFailure] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    api
      .post(`/competitions/${competitionId}/certificate`)
      .then((res) => !cancelled && setCert(res.data))
      .catch((err) => !cancelled && setFailure(err))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [competitionId]);

  const back = () => navigate("/home", { state: { tab: "competitions" } });

  return (
    <div className="cz-cert-page">
      <div className="cz-cert-wrap">
        <div className="cz-comp-head cz-no-print">
          <h2>
            <GraduationCap size={26} color="#facc15" /> {t("cert.title")}
          </h2>
          <button type="button" className="cz-comp-btn ghost small" onClick={back}>
            {t("comp.back")}
          </button>
        </div>

        {loading && <div className="cz-comp-empty">{t("cert.loading")}</div>}

        {!loading && failure && (
          <div className="cz-comp-state">
            <h2>❌</h2>
            <p>{errorMessage(failure, t)}</p>
            <button type="button" className="cz-comp-btn" onClick={back}>{t("comp.back")}</button>
          </div>
        )}

        {cert && (
          <>
            <div className="cz-comp-notice ok cz-no-print">🎓 {t("cert.congrats")}</div>
            <CertificateView cert={cert} />
          </>
        )}
      </div>
    </div>
  );
}
