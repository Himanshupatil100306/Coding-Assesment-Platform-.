import React, { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Pause, Play, Trophy, Award, Check, ArrowRight } from "lucide-react";
import useLanguage from "../i18n/useLanguage";
import "./LandingSlider.css";

// Example rows for the picture only. They are not real users.
const SAMPLE_ROWS = [
  { rank: 1, score: 100, width: "100%" },
  { rank: 2, score: 80, width: "80%" },
  { rank: 3, score: 60, width: "60%" }
];

function ContestArt({ t }) {
  return (
    <div className="ls-art">
      <span className="ls-sample">{t("land.slideSample")}</span>
      <div className="ls-board">
        <div className="ls-board-head">
          <span className="ls-live">{t("comp.statusLive")}</span>
          <Trophy size={26} className="ls-trophy" />
        </div>
        {SAMPLE_ROWS.map((row, i) => (
          <div className="ls-row ls-pop" style={{ "--i": i }} key={row.rank}>
            <b>#{row.rank}</b>
            <div className="ls-track"><div className="ls-fill" style={{ width: row.width }} /></div>
            <span>{row.score}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function CertificateArt({ t }) {
  return (
    <div className="ls-art">
      <div className="ls-cert">
        <span className="ls-watermark">{t("land.slideSample")}</span>
        <div className="ls-cert-brand">CODEZONE</div>
        <div className="ls-cert-title">CERTIFICATE OF ACHIEVEMENT</div>
        <div className="ls-cert-name">Your Name</div>
        <div className="ls-cert-line" />
        <div className="ls-cert-text">has successfully passed the coding contest</div>
        <div className="ls-seal"><Award size={30} /></div>
      </div>
    </div>
  );
}

export default function LandingSlider({ loggedIn }) {
  const { t } = useLanguage();
  const [index, setIndex] = useState(0);
  const [stopped, setStopped] = useState(false);
  const touchX = useRef(null);

  const slides = [
    { key: "contest", tag: t("home.competitions"), Art: ContestArt },
    { key: "cert", tag: t("land.slideCertTag"), Art: CertificateArt }
  ];

  const go = (next) => setIndex((next + slides.length) % slides.length);

  const onTouchEnd = (e) => {
    if (touchX.current === null) return;
    const moved = e.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    if (Math.abs(moved) > 50) go(index + (moved < 0 ? 1 : -1));
  };

  return (
    <section className="lp-section">
      <h2 className="lp-section-title" data-reveal="up">{t("land.slideTitle")}</h2>

      <div data-reveal="up">
        <div
          className={`ls-slider ${stopped ? "stopped" : ""}`}
          role="region"
          aria-roledescription="carousel"
          aria-label={t("land.slideTitle")}
          onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
          onTouchEnd={onTouchEnd}
        >
          <div className="ls-stage">
            {slides.map(({ key, tag, Art }, i) => (
              <div
                key={key}
                className={`ls-slide ${i === index ? "active" : i < index ? "before" : "after"}`}
                aria-hidden={i !== index}
              >
                <div className="ls-text">
                  <span className="ls-tag">{tag}</span>
                  <h3>{t(`land.${key}SlideTitle`)}</h3>
                  <ul>
                    {[1, 2, 3].map((n) => (
                      <li className="ls-pop" style={{ "--i": n }} key={n}>
                        <Check size={16} /> {t(`land.${key}SlidePoint${n}`)}
                      </li>
                    ))}
                  </ul>
                  <Link
                    to={loggedIn ? "/home" : "/register"}
                    state={loggedIn ? { tab: "competitions" } : undefined}
                    className="lp-btn lp-btn-primary"
                  >
                    {loggedIn ? t("land.goDashboard") : t("land.getStarted")} <ArrowRight size={16} />
                  </Link>
                </div>
                <Art t={t} />
              </div>
            ))}
          </div>

          {/* The bar fills, then the next slide is shown. It waits while the mouse or keyboard is on the slider. */}
          <div className="ls-timer" aria-hidden="true">
            <div key={index} onAnimationEnd={() => go(index + 1)} />
          </div>

          <div className="ls-controls">
            <button type="button" onClick={() => go(index - 1)} aria-label={t("land.slidePrev")}>
              <ChevronLeft size={20} />
            </button>
            {slides.map(({ key, tag }, i) => (
              <button
                key={key}
                type="button"
                className={`ls-dot ${i === index ? "on" : ""}`}
                onClick={() => go(i)}
                aria-current={i === index}
                aria-label={tag}
              />
            ))}
            <button type="button" onClick={() => go(index + 1)} aria-label={t("land.slideNext")}>
              <ChevronRight size={20} />
            </button>
            <button type="button" onClick={() => setStopped(!stopped)} aria-label={t(stopped ? "land.slidePlay" : "land.slidePause")}>
              {stopped ? <Play size={16} /> : <Pause size={16} />}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
