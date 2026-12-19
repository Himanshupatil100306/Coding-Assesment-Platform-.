import React, { useMemo, useRef } from "react";
import { Download, Printer } from "lucide-react";
import useLanguage from "../i18n/useLanguage";
import { makeQr } from "../services/qr";
import "../pages/Competitions.css";

/**
 * The address the QR code points to. By default it is the address of this website.
 * For a deployed site set VITE_PUBLIC_URL (for example https://codezone.com) so phones can reach it.
 */
export function verifyUrlFor(code) {
  const base = (import.meta.env.VITE_PUBLIC_URL || window.location.origin).replace(/\/$/, "");
  return `${base}/verify/${code}`;
}

const dateText = (ms) =>
  ms ? new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "-";

const clip = (s, n) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s || "");

const SERIF = "Georgia, 'Times New Roman', serif";

/**
 * The pass certificate, drawn as an SVG (so it stays sharp when printed or saved).
 * The certificate text is always English; the buttons around it follow the website language.
 * The QR code opens the public verification page for this certificate's unique code.
 */
export default function CertificateView({ cert, showActions = true }) {
  const { t } = useLanguage();
  const svgRef = useRef(null);

  const url = verifyUrlFor(cert.code);
  const modules = useMemo(() => {
    try {
      return makeQr(url);
    } catch {
      return null; // address too long for the built-in QR generator: the code is still printed as text
    }
  }, [url]);

  const qrPath = useMemo(() => {
    if (!modules) return "";
    let d = "";
    modules.forEach((row, y) =>
      row.forEach((dark, x) => {
        if (dark) d += `M${x} ${y}h1v1h-1z`;
      })
    );
    return d;
  }, [modules]);

  const name = cert.holderName || "";
  const nameSize = name.length <= 22 ? 54 : name.length <= 32 ? 44 : name.length <= 44 ? 34 : 28;
  const title = cert.competitionName || "";
  const titleSize = title.length <= 32 ? 32 : title.length <= 48 ? 26 : 21;

  const studies = [cert.degree && `Pursuing ${cert.degree}`, cert.collegeName && `at ${cert.collegeName}`].filter(Boolean).join(" ");
  const result =
    `with a score of ${cert.score}/100 (pass mark ${cert.passScore})` +
    (cert.rank > 0 ? ` and rank #${cert.rank} of ${cert.participantCount} participants` : "");

  const qrSize = 128;
  const qrCell = modules ? qrSize / (modules.length + 8) : 0; // 4 modules of white border on every side

  const downloadPng = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const clone = svg.cloneNode(true);
    clone.removeAttribute("style");
    clone.setAttribute("width", "1000");
    clone.setAttribute("height", "700");
    const xml = new XMLSerializer().serializeToString(clone);
    const blobUrl = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml;charset=utf-8" }));
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 2000;
      canvas.height = 1400;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(blobUrl);
      canvas.toBlob((png) => {
        if (!png) return;
        const link = document.createElement("a");
        link.href = URL.createObjectURL(png);
        link.download = `CodeZone-Certificate-${cert.code}.png`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      }, "image/png");
    };
    img.src = blobUrl;
  };

  return (
    <div>
      <div className="cz-cert-print">
        <svg
          ref={svgRef}
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 1000 700"
          width="1000"
          height="700"
          style={{ width: "100%", height: "auto", display: "block", borderRadius: "6px", boxShadow: "0 18px 50px rgba(0,0,0,0.5)" }}
          role="img"
          aria-label={`Certificate of ${name}`}
        >
          <rect width="1000" height="700" fill="#fffdf7" />
          <rect x="18" y="18" width="964" height="664" fill="none" stroke="#b8860b" strokeWidth="6" />
          <rect x="34" y="34" width="932" height="632" fill="none" stroke="#1e3a8a" strokeWidth="1.5" />
          {[[52, 52], [948, 52], [52, 648], [948, 648]].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="7" fill="#b8860b" />
          ))}

          <text x="500" y="92" textAnchor="middle" fontFamily={SERIF} fontSize="22" letterSpacing="8" fontWeight="700" fill="#1e3a8a">
            CODEZONE
          </text>
          <text x="500" y="156" textAnchor="middle" fontFamily={SERIF} fontSize="42" letterSpacing="3" fill="#1e293b">
            CERTIFICATE OF ACHIEVEMENT
          </text>
          <line x1="320" y1="178" x2="680" y2="178" stroke="#b8860b" strokeWidth="2" />

          <text x="500" y="225" textAnchor="middle" fontFamily={SERIF} fontSize="20" fontStyle="italic" fill="#475569">
            This is to certify that
          </text>
          <text x="500" y="292" textAnchor="middle" fontFamily={SERIF} fontSize={nameSize} fontStyle="italic" fontWeight="700" fill="#1e3a8a">
            {name}
          </text>
          <line x1="190" y1="308" x2="810" y2="308" stroke="#b8860b" strokeWidth="1.5" />

          {studies && (
            <text x="500" y="344" textAnchor="middle" fontFamily={SERIF} fontSize="19" fill="#334155">
              {clip(studies, 80)}
            </text>
          )}
          <text x="500" y="390" textAnchor="middle" fontFamily={SERIF} fontSize="20" fontStyle="italic" fill="#475569">
            has successfully passed the coding contest
          </text>
          <text x="500" y="436" textAnchor="middle" fontFamily={SERIF} fontSize={titleSize} fontWeight="700" fill="#0f172a">
            {clip(title, 70)}
          </text>
          <text x="500" y="478" textAnchor="middle" fontFamily={SERIF} fontSize="19" fill="#334155">
            {clip(result, 90)}
          </text>

          {/* dates */}
          <text x="110" y="572" fontFamily={SERIF} fontSize="13" fill="#64748b">CONTEST DATE</text>
          <text x="110" y="596" fontFamily={SERIF} fontSize="19" fill="#0f172a">{dateText(cert.competitionDateMs)}</text>
          <text x="110" y="628" fontFamily={SERIF} fontSize="13" fill="#64748b">ISSUED ON</text>
          <text x="110" y="652" fontFamily={SERIF} fontSize="19" fill="#0f172a">{dateText(cert.issuedAtMs)}</text>

          {/* signature */}
          <text x="500" y="598" textAnchor="middle" fontFamily={SERIF} fontSize="30" fontStyle="italic" fill="#1e3a8a">CodeZone</text>
          <line x1="400" y1="610" x2="600" y2="610" stroke="#334155" strokeWidth="1" />
          <text x="500" y="632" textAnchor="middle" fontFamily={SERIF} fontSize="13" fill="#64748b">Authorised by CodeZone</text>

          {/* QR code: scanning it opens the verification page for this certificate */}
          <rect x="802" y="498" width={qrSize} height={qrSize} fill="#ffffff" stroke="#cbd5e1" />
          {modules && (
            <g transform={`translate(802 498) scale(${qrCell}) translate(4 4)`} shapeRendering="crispEdges">
              <path d={qrPath} fill="#0f172a" />
            </g>
          )}
          <text x="861" y="636" textAnchor="middle" fontFamily={SERIF} fontSize="12" fill="#64748b">Scan to verify</text>
          <text x="861" y="652" textAnchor="middle" fontFamily="'Courier New', monospace" fontSize="11" fill="#0f172a">{cert.code}</text>
        </svg>
      </div>

      {showActions && (
        <div className="cz-no-print" style={{ marginTop: "18px", display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" className="cz-comp-btn" onClick={downloadPng}>
            <Download size={14} style={{ verticalAlign: "-2px" }} /> {t("cert.download")}
          </button>
          <button type="button" className="cz-comp-btn ghost" onClick={() => window.print()}>
            <Printer size={14} style={{ verticalAlign: "-2px" }} /> {t("cert.print")}
          </button>
          <span style={{ color: "#94a3b8", fontSize: "12px", wordBreak: "break-all" }}>
            {t("cert.verifyLink")} <a href={url} style={{ color: "#7dd3fc" }}>{url}</a>
          </span>
        </div>
      )}
    </div>
  );
}
