import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import axios from "axios";
import { BadgeCheck, ShieldAlert } from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import CertificateView from "../components/CertificateView";
import PracticeCertificateSvg from "../components/PracticeCertificateSvg";
import "./Home.css";
import "./Competitions.css";

// PUBLIC page opened by scanning the QR code on a certificate (no login needed).
// It asks the server whether a certificate with this code exists. A forged certificate has no matching
// record, so it is reported as not found.
export default function VerifyCertificate() {
  const { code } = useParams();
  const { t } = useLanguage();

  const [state, setState] = useState({ status: "loading", cert: null });

  useEffect(() => {
    let cancelled = false;
    // plain axios (not the shared client): this page must work without being logged in
    axios
      .get(`${api.defaults.baseURL}/certificates/verify/${encodeURIComponent(code)}`)
      .then((res) => !cancelled && setState({ status: "valid", cert: res.data }))
      .catch((err) => {
        if (err.response?.status !== 404) throw err;
        // not a contest certificate: it may be a practice milestone certificate
        return axios
          .get(`${api.defaults.baseURL}/certifications/verify/${encodeURIComponent(code)}`)
          .then((res) => !cancelled && setState({ status: "practice", cert: res.data }));
      })
      .catch((err) => {
        if (cancelled) return;
        setState({ status: err.response?.status === 404 ? "invalid" : "error", cert: null });
      });
    return () => {
      cancelled = true;
    };
  }, [code]);

  const cert = state.cert;

  return (
    <div className="cz-cert-page">
      <div className="cz-cert-wrap">
        {state.status === "loading" && <div className="cz-comp-empty">{t("cert.verifying")}</div>}

        {state.status === "valid" && (
          <>
            <div className="cz-comp-state" style={{ maxWidth: "none", borderColor: "rgba(34,197,94,0.6)" }}>
              <BadgeCheck size={46} color="#4ade80" />
              <h2 style={{ color: "#4ade80" }}>{t("cert.authentic")}</h2>
              <p style={{ marginBottom: 0 }}>{t("cert.authenticText")}</p>
            </div>

            <div className="cz-comp-stats">
              <div className="cz-comp-stat"><span>{t("cert.holder")}</span><b style={{ fontSize: "16px" }}>{cert.holderName}</b></div>
              <div className="cz-comp-stat"><span>{t("cert.college")}</span><b style={{ fontSize: "16px" }}>{cert.collegeName || "-"}</b></div>
              <div className="cz-comp-stat"><span>{t("cert.degree")}</span><b style={{ fontSize: "16px" }}>{cert.degree || "-"}</b></div>
              <div className="cz-comp-stat"><span>{t("cert.competition")}</span><b style={{ fontSize: "16px" }}>{cert.competitionName}</b></div>
              <div className="cz-comp-stat"><span>{t("cert.score")}</span><b>{cert.score}/100</b></div>
              <div className="cz-comp-stat"><span>{t("cert.id")}</span><b style={{ fontSize: "15px", fontFamily: "monospace" }}>{cert.code}</b></div>
            </div>

            <CertificateView cert={cert} showActions={false} />
          </>
        )}

        {state.status === "practice" && (
          <>
            <div className="cz-comp-state" style={{ maxWidth: "none", borderColor: "rgba(34,197,94,0.6)" }}>
              <BadgeCheck size={46} color="#4ade80" />
              <h2 style={{ color: "#4ade80" }}>{t("cert.authentic")}</h2>
              <p style={{ marginBottom: 0 }}>{t("cert.authenticText")}</p>
            </div>
            <PracticeCertificateSvg
              name={cert.name}
              title={cert.title}
              level={cert.level}
              language={cert.language}
              problems={cert.problems}
              issuedAt={cert.issuedAt}
              id={code}
            />
          </>
        )}

        {state.status === "invalid" && (
          <div className="cz-comp-state" style={{ borderColor: "rgba(239,68,68,0.6)" }}>
            <ShieldAlert size={46} color="#f87171" />
            <h2 style={{ color: "#f87171" }}>{t("cert.notFound")}</h2>
            <p style={{ marginBottom: 0 }}>{t("cert.notFoundText")}</p>
          </div>
        )}

        {state.status === "error" && (
          <div className="cz-comp-state">
            <h2>❌</h2>
            <p style={{ marginBottom: 0 }}>{t("cert.serverError")}</p>
          </div>
        )}

        <p style={{ textAlign: "center", marginTop: "24px" }}>
          <a href="/" style={{ color: "#7dd3fc" }}>CodeZone</a>
        </p>
      </div>
    </div>
  );
}
