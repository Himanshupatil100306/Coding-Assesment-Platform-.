import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff, LogIn, ShieldCheck, Code2, Trophy, Award, ClipboardList, Lightbulb, BarChart3, Flame, CheckCircle2 } from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import BrandIcon from "../components/BrandIcon";
import GoogleSignInButton from "../components/GoogleSignInButton";
import "./LoginSplit.css";

const FEATURES = [
  [Code2, "Run and Submit", "Sample and hidden tests with instant verdicts"],
  [Trophy, "Live contests", "Timed rounds with leaderboards"],
  [Award, "Certificates", "Milestone and language certificates with QR check"],
  [ClipboardList, "Assessments", "Take exams or host your own"],
  [Lightbulb, "Hints and editorials", "Get unstuck without spoilers"],
  [BarChart3, "Analytics", "Streaks, rank and progress at a glance"]
];

const ADMIN_FEATURES = [
  [Code2, "Problems", "Add, edit, duplicate and bulk manage"],
  [Trophy, "Contests", "Create, schedule and monitor"],
  [Award, "Certifications", "Milestone and language rules"],
  [BarChart3, "Users", "Search, block, export and insights"]
];

const LANGS = ["Java", "Python", "C++", "JavaScript", "C#", "Rust"];

export default function Login({ initialAdmin = false }) {
  const [isAdminMode, setIsAdminMode] = useState(initialAdmin);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false); // true while a login request is running

  const [userEmail, setUserEmail] = useState("");
  const [userPassword, setUserPassword] = useState("");
  const [userError, setUserError] = useState("");

  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminError, setAdminError] = useState("");

  const navigate = useNavigate();
  const { t } = useLanguage();

  const handleUserSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setUserError("");
    setBusy(true);
    try {
      const res = await api.post("/auth/login", { email: userEmail, password: userPassword });
      localStorage.setItem("token", res.data.token);
      localStorage.setItem("user", JSON.stringify(res.data));
      navigate(res.data.role === "ADMIN" ? "/admin" : "/home");
    } catch (err) {
      setUserError(err.response?.data?.message || t("auth.invalidCredentials"));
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

  const email = isAdminMode ? adminEmail : userEmail;
  const password = isAdminMode ? adminPassword : userPassword;
  const error = isAdminMode ? adminError : userError;
  const setEmail = isAdminMode ? setAdminEmail : setUserEmail;
  const setPassword = isAdminMode ? setAdminPassword : setUserPassword;
  const perks = isAdminMode ? ADMIN_FEATURES : FEATURES;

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

          <div className="lg-tabs" role="tablist" aria-label="Login type">
            <button type="button" role="tab" aria-selected={!isAdminMode} className={!isAdminMode ? "on" : ""} onClick={() => setIsAdminMode(false)}>
              <LogIn size={15} /> {t("nav.userLogin")}
            </button>
            <button type="button" role="tab" aria-selected={isAdminMode} className={isAdminMode ? "on" : ""} onClick={() => setIsAdminMode(true)}>
              <ShieldCheck size={15} /> {t("nav.adminLogin")}
            </button>
          </div>

          <h1 className="lg-title">{isAdminMode ? t("auth.adminTitle") : "Welcome back!"}</h1>
          <p className="lg-sub">
            {isAdminMode
              ? t("auth.adminDesc")
              : "Sign in to continue solving problems, join contests and track your certificates."}
          </p>

          <form onSubmit={isAdminMode ? handleAdminSubmit : handleUserSubmit}>
            {error && (
              <div className="lg-alert" role="alert">
                <span aria-hidden="true">!</span>
                {error}
              </div>
            )}

            <label className="lg-label" htmlFor="lg-email">{isAdminMode ? t("auth.adminEmail") : "Email"}</label>
            <div className="lg-field">
              <Mail size={17} />
              <input
                id="lg-email"
                type="email"
                placeholder="Enter your email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <label className="lg-label" htmlFor="lg-password">{isAdminMode ? t("auth.adminPassword") : "Password"}</label>
            <div className="lg-field">
              <Lock size={17} />
              <input
                id="lg-password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              {eyeButton}
            </div>

            <div className="lg-row">
              <label className="lg-remember">
                <input type="checkbox" defaultChecked />
                {t("auth.rememberMe")}
              </label>
              {!isAdminMode && <Link to="/forgot-password" className="lg-link">Forgot password?</Link>}
            </div>

            <button type="submit" className="lg-submit" disabled={busy}>
              {busy ? <span className="lg-spin" aria-hidden="true" /> : isAdminMode ? <ShieldCheck size={18} /> : <LogIn size={18} />}
              {busy ? "Signing in…" : isAdminMode ? t("auth.enterAdminDashboard") : t("auth.login")}
            </button>

            {!isAdminMode && (
              <>
                <div className="lg-or"><span>OR</span></div>
                <GoogleSignInButton />
              </>
            )}
          </form>

          <p className="lg-foot">
            {isAdminMode ? (
              t("auth.protectedBy")
            ) : (
              <>
                {t("auth.noAccount")}
                <Link to="/register" className="lg-link">{t("auth.signUp")}</Link>
              </>
            )}
          </p>

          {/* extra detail under the form so the column is never empty */}
          <ul className="lg-mini">
            <li><CheckCircle2 size={14} /> Free to start</li>
            <li><CheckCircle2 size={14} /> 6 languages</li>
            <li><CheckCircle2 size={14} /> Verified certificates</li>
          </ul>
        </div>
      </section>

      {/* ================= RIGHT: INFO PANEL ================= */}
      <section className="lg-right">
        <div className="lg-right-inner">
          <span className="lg-pill">{isAdminMode ? "Administrators" : "Practice. Compete. Certify."}</span>
          <h2>{isAdminMode ? "Run the whole platform from one place" : "Sharpen your coding skills with smarter practice"}</h2>
          <p className="lg-lead">
            {isAdminMode
              ? "Manage problems, contests, users, certifications and organizer requests from the admin dashboard."
              : "Solve problems, take part in timed contests and earn certificates that anyone can verify with a QR code."}
          </p>

          <div className="lg-stats">
            <div><strong>6</strong><span>Languages</span></div>
            <div><strong>100+</strong><span>Problems</span></div>
            <div><strong>24/7</strong><span>Practice</span></div>
            <div><strong>QR</strong><span>Verified certs</span></div>
          </div>

          <ul className="lg-feats">
            {perks.map(([Icon, title, desc]) => (
              <li key={title}>
                <span><Icon size={18} aria-hidden="true" /></span>
                <div><strong>{title}</strong><small>{desc}</small></div>
              </li>
            ))}
          </ul>

          {!isAdminMode && (
            <div className="lg-run" aria-hidden="true">
              <div className="lg-run-head"><i /><i /><i /><b>Two Sum.java</b></div>
              <pre>{"int[] ans = twoSum(nums, 9);\nSystem.out.println(ans[0]);"}</pre>
              <div className="lg-run-out"><span>testCases.run()</span><em>Accepted</em></div>
            </div>
          )}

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
