import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { User, Mail, Lock, Eye, EyeOff, UserPlus, ShieldCheck, Code2, Trophy, Award, ClipboardList, BarChart3, Flame, CheckCircle2 } from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import BrandIcon from "../components/BrandIcon";
import GoogleSignInButton from "../components/GoogleSignInButton";
import "./LoginSplit.css";

const STEPS = [
  ["Create your account", "It takes less than a minute"],
  ["Solve problems", "Pick a language and press Run"],
  ["Join contests", "Climb the leaderboard"],
  ["Get certified", "Share a QR verified certificate"]
];

const PERKS = [
  [Code2, "6 languages", "Java, Python, C++, JavaScript, C#, Rust"],
  [Trophy, "Live contests", "Timed rounds and rankings"],
  [Award, "Certificates", "Milestone and language"],
  [ClipboardList, "Assessments", "Take exams from organizers"]
];

const ADMIN_FEATURES = [
  [Code2, "Problems", "Add, edit, duplicate and bulk manage"],
  [Trophy, "Contests", "Create, schedule and monitor"],
  [Award, "Certifications", "Milestone and language rules"],
  [BarChart3, "Users", "Search, block, export and insights"]
];

const LANGS = ["Java", "Python", "C++", "JavaScript", "C#", "Rust"];

/** 0 to 4: a rough guide shown under the password box. It does not block sign up. */
function strengthOf(pw) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return score;
}
const STRENGTH_LABEL = ["Too short", "Weak", "Fair", "Good", "Strong"];

export default function Register() {
  const [isAdminMode, setIsAdminMode] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminError, setAdminError] = useState("");

  const navigate = useNavigate();
  const { t } = useLanguage();

  const handleRegister = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const res = await api.post("/auth/register", { name, email, password });
      localStorage.setItem("token", res.data.token);
      localStorage.setItem("user", JSON.stringify(res.data));
      navigate("/home");
    } catch (err) {
      setError(err.response?.data?.message || t("auth.registerFailed"));
    } finally {
      setBusy(false);
    }
  };

  const handleAdminSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setAdminError("");
    setBusy(true);
    try {
      const res = await api.post("/auth/login", { email: adminEmail, password: adminPassword });
      if (res.data.role !== "ADMIN") {
        setAdminError(t("auth.accessDenied"));
        return;
      }
      localStorage.setItem("token", res.data.token);
      localStorage.setItem("user", JSON.stringify(res.data));
      navigate("/admin");
    } catch (err) {
      setAdminError(err.response?.data?.message || t("auth.invalidAdminCredentials"));
    } finally {
      setBusy(false);
    }
  };

  const eyeButton = (
    <button
      type="button"
      className="lg-eye"
      onClick={() => setShowPassword(!showPassword)}
      aria-label={showPassword ? "Hide password" : "Show password"}
      aria-pressed={showPassword}
    >
      {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
    </button>
  );

  const score = strengthOf(password);

  return (
    <div className={`lg-page ${isAdminMode ? "lg-admin" : ""}`}>
      {/* ================= LEFT: FORM ================= */}
      <section className="lg-left">
        <div className="lg-form-wrap">
          <Link to="/" className="lg-brand">
            <BrandIcon />
            <span>CodeZone</span>
            <small>{t("app.tagline")}</small>
          </Link>

          <div className="lg-tabs" role="tablist" aria-label="Account type">
            <button type="button" role="tab" aria-selected={!isAdminMode} className={!isAdminMode ? "on" : ""} onClick={() => setIsAdminMode(false)}>
              <UserPlus size={15} /> Sign up
            </button>
            <button type="button" role="tab" aria-selected={isAdminMode} className={isAdminMode ? "on" : ""} onClick={() => setIsAdminMode(true)}>
              <ShieldCheck size={15} /> {t("nav.adminLogin")}
            </button>
          </div>

          {!isAdminMode ? (
            <>
              <h1 className="lg-title">{t("auth.createTitle")}</h1>
              <p className="lg-sub">Join CodeZone to practice problems, enter contests and earn certificates.</p>

              <form onSubmit={handleRegister}>
                {error && (
                  <div className="lg-alert" role="alert">
                    <span aria-hidden="true">!</span>
                    {error}
                  </div>
                )}

                <label className="lg-label" htmlFor="rg-name">Full name</label>
                <div className="lg-field">
                  <User size={17} />
                  <input id="rg-name" type="text" placeholder="Enter your full name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
                </div>

                <label className="lg-label" htmlFor="rg-email">Email</label>
                <div className="lg-field">
                  <Mail size={17} />
                  <input id="rg-email" type="email" placeholder="Enter your email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>

                <label className="lg-label" htmlFor="rg-password">Password</label>
                <div className="lg-field">
                  <Lock size={17} />
                  <input
                    id="rg-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Create a password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  {eyeButton}
                </div>

                <div className="lg-strength" aria-live="polite">
                  <div className={`lg-meter s${score}`}>
                    {[1, 2, 3, 4].map((n) => <i key={n} className={score >= n ? "on" : ""} />)}
                  </div>
                  <span>{password ? STRENGTH_LABEL[score] : "Use 8+ characters with letters, numbers and a symbol"}</span>
                </div>

                <button type="submit" className="lg-submit" disabled={busy}>
                  {busy ? <span className="lg-spin" aria-hidden="true" /> : <UserPlus size={18} />}
                  {busy ? "Creating account…" : t("auth.createAccount")}
                </button>

                <div className="lg-or"><span>OR</span></div>
                <GoogleSignInButton />
              </form>

              <p className="lg-foot">
                {t("auth.haveAccount")}
                <Link to="/login" className="lg-link">{t("auth.signIn")}</Link>
              </p>
            </>
          ) : (
            <>
              <h1 className="lg-title">{t("auth.adminTitle")}</h1>
              <p className="lg-sub">{t("auth.adminDesc")}</p>

              <form onSubmit={handleAdminSubmit}>
                {adminError && (
                  <div className="lg-alert" role="alert">
                    <span aria-hidden="true">!</span>
                    {adminError}
                  </div>
                )}

                <label className="lg-label" htmlFor="rg-aemail">{t("auth.adminEmail")}</label>
                <div className="lg-field">
                  <Mail size={17} />
                  <input id="rg-aemail" type="email" placeholder="Enter your email" autoComplete="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} required />
                </div>

                <label className="lg-label" htmlFor="rg-apassword">{t("auth.adminPassword")}</label>
                <div className="lg-field">
                  <Lock size={17} />
                  <input
                    id="rg-apassword"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    required
                  />
                  {eyeButton}
                </div>

                <button type="submit" className="lg-submit" style={{ marginTop: 20 }} disabled={busy}>
                  {busy ? <span className="lg-spin" aria-hidden="true" /> : <ShieldCheck size={18} />}
                  {busy ? "Signing in…" : t("auth.enterAdminDashboard")}
                </button>
              </form>

              <p className="lg-foot">{t("auth.protectedBy")}</p>
            </>
          )}

          <ul className="lg-mini">
            <li><CheckCircle2 size={14} /> Free to start</li>
            <li><CheckCircle2 size={14} /> No card needed</li>
            <li><CheckCircle2 size={14} /> Verified certificates</li>
          </ul>
        </div>
      </section>

      {/* ================= RIGHT: INFO PANEL ================= */}
      <section className="lg-right">
        <div className="lg-right-inner">
          <span className="lg-pill">{isAdminMode ? "Administrators" : "Free to join"}</span>
          <h2>{isAdminMode ? "Run the whole platform from one place" : "Start your coding journey in four steps"}</h2>
          <p className="lg-lead">
            {isAdminMode
              ? "Manage problems, contests, users, certifications and organizer requests from the admin dashboard."
              : "Create an account and get the problem bank, contests, assessments and certificates straight away."}
          </p>

          {!isAdminMode && (
            <ol className="lg-steps">
              {STEPS.map(([title, desc], i) => (
                <li key={title}>
                  <b>{i + 1}</b>
                  <div><strong>{title}</strong><small>{desc}</small></div>
                </li>
              ))}
            </ol>
          )}

          <div className="lg-stats">
            <div><strong>6</strong><span>Languages</span></div>
            <div><strong>100+</strong><span>Problems</span></div>
            <div><strong>24/7</strong><span>Practice</span></div>
            <div><strong>QR</strong><span>Verified certs</span></div>
          </div>

          <ul className="lg-feats">
            {(isAdminMode ? ADMIN_FEATURES : PERKS).map(([Icon, title, desc]) => (
              <li key={title}>
                <span><Icon size={18} aria-hidden="true" /></span>
                <div><strong>{title}</strong><small>{desc}</small></div>
              </li>
            ))}
          </ul>

          <div className="lg-langs">
            <span className="lg-langs-title">
              <Flame size={13} /> Practice in
            </span>
            <div>
              {LANGS.map((name) => <span key={name}>{name}</span>)}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
