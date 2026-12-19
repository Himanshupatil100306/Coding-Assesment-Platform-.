import React from "react";
import { makeQr } from "../services/qr";
import { verifyUrlFor } from "./CertificateView";

// Medal colours for each certification level: [dark, light]
const LEVELS = {
  BRONZE: ["#8a4b12", "#e0a060"],
  SILVER: ["#64748b", "#e2e8f0"],
  GOLD: ["#b7791f", "#fde68a"],
  PLATINUM: ["#0e7490", "#a5f3fc"],
  DIAMOND: ["#4338ca", "#c7d2fe"]
};

const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "Arial, Helvetica, sans-serif";
const NAVY = "#102a56";
const GOLD = "#c8962e";

const scallop = (r1, r2, count) =>
  Array.from({ length: count }, (_, i) => {
    const r = i % 2 === 0 ? r1 : r2;
    const a = (Math.PI * 2 * i) / count;
    return `${(r * Math.cos(a)).toFixed(1)},${(r * Math.sin(a)).toFixed(1)}`;
  }).join(" ");

function qrPathFor(url) {
  try {
    const modules = makeQr(url);
    let d = "";
    modules.forEach((row, y) => row.forEach((dark, x) => { if (dark) d += `M${x} ${y}h1v1h-1z`; }));
    return { d, size: modules.length };
  } catch {
    return null; // address too long for the QR generator: the ID is still printed
  }
}

function Corner() {
  return (
    <>
      <path d="M0 0H350C250 18 205 45 140 85C75 125 25 180 0 270Z" fill={GOLD} />
      <path d="M0 0H310C225 15 180 40 122 75C65 112 22 160 0 232Z" fill="#fff" />
      <path d="M0 0H290C210 14 168 36 112 68C58 102 20 145 0 210Z" fill={NAVY} />
    </>
  );
}

/** Landscape certificate for practice milestones, drawn as SVG so it keeps its shape on screen and in print. */
export default function PracticeCertificateSvg({ name = "", title, level, problems, language, issuedAt, id }) {
  const [dark, light] = LEVELS[level] || LEVELS.BRONZE;
  const qr = qrPathFor(verifyUrlFor(id));
  const nameSize = name.length <= 22 ? 56 : name.length <= 32 ? 44 : name.length <= 44 ? 34 : 27;
  const issued = new Date(issuedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 700" role="img" aria-label={`${title} certificate of ${name}`}>
      <defs>
        <radialGradient id="cz-medal" cx="35%" cy="30%" r="80%">
          <stop offset="0" stopColor={light} />
          <stop offset="1" stopColor={dark} />
        </radialGradient>
      </defs>

      <rect width="1000" height="700" fill="#fff" />
      <Corner />
      <g transform="translate(1000 700) rotate(180) scale(0.55)"><Corner /></g>
      <rect x="14" y="14" width="972" height="672" fill="none" stroke={GOLD} strokeWidth="1.5" />

      {/* level medal */}
      <g transform="translate(128 118)">
        <path d="M-38 30L-58 116L-30 103L-12 124L2 46Z" fill={NAVY} />
        <path d="M38 30L58 116L30 103L12 124L-2 46Z" fill={NAVY} />
        <polygon points={scallop(72, 66, 56)} fill="url(#cz-medal)" />
        <circle r="54" fill={NAVY} stroke="#fff" strokeWidth="3" />
        <text y="-18" textAnchor="middle" fontSize="15" fill={light}>★ ★ ★</text>
        <text y="8" textAnchor="middle" fontFamily={SANS} fontSize="17" fontWeight="700" letterSpacing="1" fill="#fff">{level}</text>
        <text y="28" textAnchor="middle" fontFamily={SANS} fontSize="11" letterSpacing="1" fill={light}>LEVEL</text>
      </g>

      {/* brand */}
      <rect x="406" y="58" width="42" height="42" rx="10" fill="#2563eb" />
      <text x="427" y="85" textAnchor="middle" fontFamily="'Courier New', monospace" fontSize="16" fontWeight="700" fill="#fff">&lt;/&gt;</text>
      <text x="458" y="89" fontFamily={SANS} fontSize="28" fontWeight="700" fill={NAVY}>CodeZone</text>

      {/* QR code: opens the public verification page */}
      {qr && (
        <g>
          <rect x="826" y="44" width="124" height="124" fill="#fff" />
          <g transform={`translate(826 44) scale(${124 / (qr.size + 8)}) translate(4 4)`} shapeRendering="crispEdges">
            <path d={qr.d} fill="#000" />
          </g>
          <text x="888" y="182" textAnchor="middle" fontFamily={SANS} fontSize="12" fill="#64748b">Scan to verify</text>
        </g>
      )}

      <text x="500" y="196" textAnchor="middle" fontFamily={SERIF} fontSize="60" letterSpacing="5" fill={NAVY}>CERTIFICATE</text>
      <text x="500" y="232" textAnchor="middle" fontFamily={SANS} fontSize="19" letterSpacing="5" fill={GOLD}>OF ACHIEVEMENT</text>

      <text x="500" y="306" textAnchor="middle" fontFamily={SANS} fontSize="20" fill="#1f2937">This certificate is proudly presented by CodeZone to</text>
      <text x="500" y="378" textAnchor="middle" fontFamily={SERIF} fontSize={nameSize} fontStyle="italic" fontWeight="700" fill="#0f172a">{name}</text>
      <line x1="170" y1="400" x2="830" y2="400" stroke={GOLD} strokeWidth="2" />

      <text x="500" y="440" textAnchor="middle" fontFamily={SANS} fontSize="18" fill="#374151">
        {`acknowledging successful completion of ${problems} unique ${language || "coding"} problems and earning the title`}
      </text>
      <text x="500" y="490" textAnchor="middle" fontFamily={SERIF} fontSize="34" fontWeight="700" fill="#1d4ed8">{title}</text>

      {/* details */}
      <text x="70" y="588" fontFamily={SANS} fontSize="17" fill="#1f2937">{`Date: ${issued}`}</text>
      <text x="70" y="618" fontFamily={SANS} fontSize="14" fill="#1f2937">Certificate ID:</text>
      <text x="70" y="640" fontFamily="'Courier New', monospace" fontSize="13" fill="#1f2937">{id}</text>

      <text x="535" y="605" textAnchor="middle" fontFamily={SERIF} fontSize="30" fontStyle="italic" fill={NAVY}>CodeZone</text>
      <line x1="450" y1="617" x2="620" y2="617" stroke="#475569" />
      <text x="535" y="638" textAnchor="middle" fontFamily={SANS} fontSize="13" fill="#64748b">Authorised signatory</text>

      {/* seal */}
      <g transform="translate(756 592)" fill="none" stroke="#475569">
        <polygon points={scallop(56, 52, 64)} />
        <circle r="45" />
        <circle r="31" />
        <g stroke="none" fill="#475569" fontFamily={SANS} textAnchor="middle" fontWeight="700">
          <text y="-34" fontSize="8" letterSpacing="1">VERIFIED</text>
          <text y="5" fontSize="12">CodeZone</text>
          <text y="41" fontSize="8">★ ★ ★</text>
        </g>
      </g>
    </svg>
  );
}
