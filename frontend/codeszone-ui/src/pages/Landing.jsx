import React, { useRef } from "react";
import { Link } from "react-router-dom";
import { Code2, Zap, Trophy, BarChart3, ArrowRight, ShieldCheck, Award, Flame, Lightbulb, Send, ClipboardList } from "lucide-react";
import useLanguage from "../i18n/useLanguage";
import "./Landing.css";
import "./LandingAnimations.css";
import { useScrollEffects, cardMotion, LiveCodeCard } from "../components/LandingEffects";
import LandingSlider from "../components/LandingSlider";
import LandingMore, { LandingFooterLinks } from "../components/LandingMore";
import BrandIcon from "../components/BrandIcon";
import "./LandingTheme.css"; // loaded last so its fonts, layout and colours win

const LANGUAGES = ["Java", "Python", "C++", "JavaScript", "C#", "Rust"];

export default function Landing() {
  const { t } = useLanguage();
  const rootRef = useRef(null);
  useScrollEffects(rootRef);

  let loggedIn = false;
  try {
    loggedIn = !!localStorage.getItem("user");
  } catch {
    loggedIn = false;
  }

  const features = [
    { icon: <Code2 size={22} />, title: t("land.f1Title"), desc: t("land.f1Desc") },
    { icon: <Zap size={22} />, title: t("land.f2Title"), desc: t("land.f2Desc") },
    { icon: <Trophy size={22} />, title: t("land.f3Title"), desc: t("land.f3Desc") },
    { icon: <BarChart3 size={22} />, title: t("land.f4Title"), desc: t("land.f4Desc") },
  ];

  return (
    <div className="lp-root" ref={rootRef}>
      <div className="lp-progress" aria-hidden="true" />
      <div className="lp-bg" aria-hidden="true"><i /><i /><i /></div>

      {/* ================= HEADER ================= */}
      <header className="lp-header">
        <div className="lp-logo">
          <BrandIcon />
          <span>CodeZone</span>
        </div>

        <nav className="lp-header-actions">
          <Link to="/admin-login" className="lp-link">
            <ShieldCheck size={15} /> {t("nav.adminLogin")}
          </Link>
          {loggedIn ? (
            <Link to="/home" className="lp-btn lp-btn-primary">{t("land.goDashboard")}</Link>
          ) : (
            <>
              <Link to="/login" className="lp-btn lp-btn-ghost">{t("land.login")}</Link>
              <Link to="/register" className="lp-btn lp-btn-primary">{t("nav.register")}</Link>
            </>
          )}
        </nav>
      </header>

      {/* ================= HERO ================= */}
      <section className="lp-hero">
        {/* side cards: fill the empty margins on wide screens (examples only, not real data) */}
        <div className="lm-side lm-side-left" aria-hidden="true">
          <div className="lp-float lm-float">
            <div className="lm-float-title"><Code2 size={14} /> Problem of the day</div>
            <strong>Two Sum</strong>
            <div className="lm-chips"><span>EASY</span><span>ARRAY</span><span>HASHMAP</span></div>
            <small>Acceptance rate 78%</small>
          </div>
          <div className="lp-float lm-float">
            <div className="lm-float-title"><BarChart3 size={14} /> Runs by language</div>
            {[["Java", "90%"], ["Python", "70%"], ["C++", "45%"]].map(([name, width]) => (
              <div className="lm-board-row lm-lang" key={name}><span>{name}</span><i><u style={{ width }} /></i></div>
            ))}
          </div>
          <div className="lp-float lm-float">
            <div className="lm-float-title"><Lightbulb size={14} /> Hint 1</div>
            <small>Think about storing the numbers you have already seen in a hash map.</small>
          </div>
        </div>
        <div className="lm-side lm-side-right" aria-hidden="true">
          <div className="lp-float lm-float">
            <div className="lm-float-title"><Send size={14} /> Recent submissions</div>
            {[["Two Sum", "Accepted", true], ["Valid Parentheses", "Accepted", true], ["Binary Search", "Wrong answer", false]].map(([name, verdict, ok]) => (
              <div className="lm-sub" key={name}><span>{name}</span><em className={ok ? "ok" : "bad"}>{verdict}</em></div>
            ))}
          </div>
          <div className="lp-float lm-float">
            <div className="lm-float-title"><Award size={14} /> Next milestone</div>
            <strong>Silver Coder</strong>
            <div className="lm-board-row lm-lang"><span>7 / 10</span><i><u style={{ width: "70%" }} /></i></div>
            <small>3 more problems to go</small>
          </div>
          <div className="lp-float lm-float">
            <div className="lm-float-title"><ClipboardList size={14} /> Assessment</div>
            <strong>Java Screening Test</strong>
            <div className="lm-chips"><span>45 min</span><span>20 questions</span></div>
            <small>Invitation sent by email</small>
          </div>
        </div>

        <div className="lp-hero-text">
          <span className="lp-pill">{t("app.tagline")}</span>
          <h1>
            {t("land.heroTitle1")}
            <br />
            <span className="lp-accent">{t("land.heroTitle2")}</span>
          </h1>
          <p>{t("land.heroSub")}</p>

          <div className="lp-hero-cta">
            {loggedIn ? (
              <Link to="/home" className="lp-btn lp-btn-primary lp-btn-lg">
                {t("land.goDashboard")} <ArrowRight size={18} />
              </Link>
            ) : (
              <>
                <Link to="/register" className="lp-btn lp-btn-primary lp-btn-lg">
                  {t("land.getStarted")} <ArrowRight size={18} />
                </Link>
                <Link to="/login" className="lp-btn lp-btn-ghost lp-btn-lg">
                  {t("land.haveAccount")}
                </Link>
              </>
            )}
          </div>

          <div className="lp-langs">{t("land.langs")}</div>
        </div>

        <div className="lp-hero-art">
          <div className="lp-float lp-float-code">&lt;/&gt;</div>
          <svg className="lp-cube" width="260" height="260" viewBox="0 0 200 200" style={{ filter: "drop-shadow(0 0 30px rgba(56, 189, 248, 0.6))" }}>
            <ellipse cx="100" cy="105" rx="92" ry="38" transform="rotate(-25 100 105)" stroke="#38bdf8" strokeWidth="3" fill="none" strokeDasharray="8 6" />
            <polygon points="100,25 170,65 100,105 30,65" fill="#38bdf8" fillOpacity="0.85" stroke="#e0f2fe" strokeWidth="2" />
            <polygon points="30,65 100,105 100,180 30,140" fill="#2563eb" fillOpacity="0.85" stroke="#7dd3fc" strokeWidth="2" />
            <polygon points="100,105 170,65 170,140 100,180" fill="#7c3aed" fillOpacity="0.85" stroke="#d8b4fe" strokeWidth="2" />
          </svg>
          <LiveCodeCard verdict={t("auth.verdictAccepted")} />

          {/* extra cards that fill the empty corners of the window (pictures only, not real users) */}
          <div className="lp-float lm-float lm-board" aria-hidden="true">
            <div className="lm-float-title"><Trophy size={14} /> Leaderboard</div>
            {[["1", "Aarav", "100", "100%"], ["2", "Meera", "80", "80%"], ["3", "Kabir", "60", "60%"]].map(([rank, name, score, width]) => (
              <div className="lm-board-row" key={rank}>
                <b>#{rank}</b><span>{name}</span><i><u style={{ width }} /></i><em>{score}</em>
              </div>
            ))}
          </div>
          <div className="lp-float lm-float lm-contest" aria-hidden="true">
            <div className="lm-float-title"><i className="lm-dot" /> Contest live</div>
            <strong>Weekly Challenge</strong>
            <small>Ends in 00:42:15</small>
            <div className="lm-chips"><span>3 problems</span><span>120 joined</span></div>
          </div>
          <div className="lp-float lm-float lm-cert" aria-hidden="true">
            <span className="lm-cert-icon"><Award size={18} /></span>
            <div><strong>Gold Coder</strong><small>Certificate earned</small></div>
          </div>
          <div className="lp-float lm-float lm-streak" aria-hidden="true">
            <Flame size={16} /> 7 day streak
          </div>
        </div>
      </section>

      {/* ================= MOVING LANGUAGE STRIP ================= */}
      <div className="lp-marquee" aria-hidden="true">
        <div className="lp-marquee-track">
          {/* two identical halves make the loop seamless */}
          {[0, 1].map((half) =>
            [...LANGUAGES, ...LANGUAGES, ...LANGUAGES].map((name, i) => <span key={`${half}-${i}`}>{name}</span>)
          )}
        </div>
      </div>

      {/* ================= FEATURES ================= */}
      <section className="lp-section">
        <h2 className="lp-section-title" data-reveal="up">{t("land.featuresTitle")}</h2>
        <p className="lm-lead" data-reveal="up">Everything you need to practice, compete and prove your skills.</p>
        <div className="lp-features">
          {features.map((f, i) => (
            <div className="lp-card" key={i} data-reveal="up" style={{ "--delay": `${i * 0.12}s` }} {...cardMotion}>
              <div className="lp-card-icon">{f.icon}</div>
              <h3>{f.title}</h3>
              <p>{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ================= CONTESTS & CERTIFICATES SLIDER ================= */}
      <LandingSlider loggedIn={loggedIn} />

      {/* ================= MORE: stats, every feature, journey, FAQ ================= */}
      <LandingMore loggedIn={loggedIn} />

      {/* ================= HOW IT WORKS ================= */}
      <section className="lp-section lm-rel">
        <div className="lm-side lm-side-left lm-mid" aria-hidden="true">
          <div className="lp-float lm-float">
            <div className="lm-float-title"><Zap size={14} /> Free to start</div>
            <strong>No card needed</strong>
            <small>Create an account and solve your first problem in minutes.</small>
          </div>
          <div className="lp-float lm-float">
            <div className="lm-float-title"><Code2 size={14} /> Your choice of language</div>
            <div className="lm-chips">{LANGUAGES.map((name) => <span key={name}>{name}</span>)}</div>
          </div>
        </div>
        <div className="lm-side lm-side-right lm-mid" aria-hidden="true">
          <div className="lp-float lm-float">
            <div className="lm-float-title"><ShieldCheck size={14} /> Secure judging</div>
            <small>Hidden test cases stay on the server, so results are fair for everyone.</small>
          </div>
          <div className="lp-float lm-float">
            <div className="lm-float-title"><Award size={14} /> Verified certificates</div>
            <small>Every certificate has a QR code anyone can scan to check it.</small>
          </div>
        </div>
        <h2 className="lp-section-title" data-reveal="up">{t("land.howTitle")}</h2>
        <p className="lm-lead" data-reveal="up">From your first line of code to a verified certificate.</p>
        <ol className="lp-steps">
          {[1, 2, 3, 4].map((n) => (
            <li key={n} data-reveal={n % 2 ? "left" : "right"}>
              <span className="lp-step-num">{n}</span>
              <div>
                <h3>{t(`land.step${n}Title`)}</h3>
                <p>{t(`land.step${n}Desc`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ================= FINAL CTA ================= */}
      {!loggedIn && (
        <section className="lp-section">
          <div className="lp-cta-box" data-reveal="up">
            <h2>{t("land.ctaTitle")}</h2>
            <p>{t("land.ctaSub")}</p>
            <Link to="/register" className="lp-btn lp-btn-primary lp-btn-lg">
              {t("land.getStarted")} <ArrowRight size={18} />
            </Link>
          </div>
        </section>
      )}

      <LandingFooterLinks loggedIn={loggedIn} />

      <footer className="lp-footer">
        © {new Date().getFullYear()} CodeZone. {t("land.rights")}
      </footer>
    </div>
  );
}
