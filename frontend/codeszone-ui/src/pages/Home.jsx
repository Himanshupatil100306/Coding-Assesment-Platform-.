import React, { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Home as HomeIcon, Code2, Send, Trophy,
  BarChart3, Settings as SettingsIcon, Shuffle, Sun, Moon, Bell,
  CheckSquare, Clock, Star, Award, LogOut, ShieldCheck, UserCog, FileText
} from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import useLightMode from "../services/theme";
import CompetitionsPanel from "../components/CompetitionsPanel";
import LeaderboardTab from "../components/LeaderboardTab";
import SubmissionsDashboard from "../components/SubmissionsDashboard";
import BrandIcon from "../components/BrandIcon";
import ProblemsTab from "../components/ProblemsTab";
import AnalyticsTab from "../components/AnalyticsTab";
import RuntimeUsage from "../components/RuntimeUsage";
import SettingsTab from "../components/SettingsTab";
import AppSettings from "../components/AppSettings";
import usePreferences from "../services/preferences";
import TopBarInfo from "../components/TopBarInfo";
import CertificationsTab from "../components/CertificationsTab";
import ChatBot from "../components/ChatBot";
import PrivacyPolicy from "../components/PrivacyPolicy";
import AssessmentsNav from "../components/assessments/AssessmentsNav";
import AssessmentsModule from "../components/assessments/AssessmentsModule";
import { DashboardExtras, DifficultyProgress, QuickActions } from "./DashboardWidgets";
import "./Home.css";
import "./SidebarPolish.css";

// Pages whose title is not in the translation files
const PAGE_TITLES = { certifications: "Certifications", privacy: "Privacy Policy", profile: "Profile Settings" };

export default function Home() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useLanguage();

  const [user, setUser] = useState(() => {
    const str = localStorage.getItem("user");
    return str ? JSON.parse(str) : null;
  });

  // The Assessments pages have their own URLs (/assessments/...) and share this dashboard layout.
  const inAssessments = location.pathname.startsWith("/assessments");
  const [selectedTab, setSelectedTab] = useState(location.state?.tab || "overview");
  const activeTab = inAssessments ? null : selectedTab;
  const [searchQuery, setSearchQuery] = useState(location.state?.search || "");
  const setActiveTab = (tab, search) => {
    setSelectedTab(tab);
    if (inAssessments) navigate("/home", { state: { tab, search } });
  };
  const [lightMode, setLightMode] = useLightMode();
  const [prefs] = usePreferences();

  // Backend Data States
  const [problems, setProblems] = useState([]);
  const [dashData, setDashData] = useState({
    solvedCount: 0,
    solvedProblemIds: [],
    totalSubmissions: 0,
    totalPoints: 0,
    rank: "#-",
    runtimeCounts: { Python: 0, Java: 0, "C++": 0, JavaScript: 0, "C#": 0, Rust: 0 },
    submissions: [],
    leaderboard: [],
    users: []
  });

  const fetchAllData = () => {
    api.get("/problems").then((res) => setProblems(res.data)).catch(() => {});
    api.get("/dashboard/overview").then((res) => setDashData(res.data)).catch(() => {});
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  // Opens a random unsolved problem (any problem once all are solved).
  const openRandomProblem = () => {
    const unsolved = problems.filter((p) => !dashData.solvedProblemIds?.includes(p.id));
    const pool = unsolved.length ? unsolved : problems;
    if (!pool.length) return;
    navigate(`/problems/${pool[Math.floor(Math.random() * pool.length)].id}`);
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
  };

  const handleNameChange = (name) => {
    const updated = { ...user, name };
    localStorage.setItem("user", JSON.stringify(updated));
    setUser(updated);
    fetchAllData();
  };

  const initials = user?.name
    ? user.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
    : "CZ";

  return (
    <div className={`cz-dash-layout ${lightMode ? "light-mode" : ""} ${inAssessments ? "cz-as-page" : ""}`}>
      
      {/* ================= LEFT SIDEBAR ================= */}
      <aside className="cz-sidebar">
        <div>
          <div className="cz-sidebar-logo">
            <BrandIcon />
            <span>CodeZone</span>
          </div>

          <nav className="cz-nav-list">
            <button className={`cz-nav-item ${activeTab === "overview" ? "active" : ""}`} onClick={() => setActiveTab("overview")}>
              <HomeIcon size={18} /> {t("home.overview")}
            </button>
            <button className={`cz-nav-item ${activeTab === "problems" ? "active" : ""}`} onClick={() => setActiveTab("problems")}>
              <Code2 size={18} /> {t("home.problems")}
            </button>
            <button className={`cz-nav-item ${activeTab === "competitions" ? "active" : ""}`} onClick={() => setActiveTab("competitions")}>
              <Trophy size={18} /> {t("home.competitions")}
            </button>
            <AssessmentsNav />
            <button className={`cz-nav-item ${activeTab === "submissions" ? "active" : ""}`} onClick={() => setActiveTab("submissions")}>
              <Send size={18} /> {t("home.submissions")}
            </button>
            <button className={`cz-nav-item ${activeTab === "leaderboard" ? "active" : ""}`} onClick={() => setActiveTab("leaderboard")}>
              <Trophy size={18} /> {t("home.leaderboard")}
            </button>
            <button className={`cz-nav-item ${activeTab === "certifications" ? "active" : ""}`} onClick={() => setActiveTab("certifications")}>
              <Award size={18} /> Certifications
            </button>
            <button className={`cz-nav-item ${activeTab === "analytics" ? "active" : ""}`} onClick={() => setActiveTab("analytics")}>
              <BarChart3 size={18} /> {t("home.analytics")}
            </button>
            <button className={`cz-nav-item ${activeTab === "settings" ? "active" : ""}`} onClick={() => setActiveTab("settings")}>
              <SettingsIcon size={18} /> {t("home.settings")}
            </button>
            {user?.role === "ADMIN" && (
              <button className="cz-nav-item" style={{ color: "#facc15" }} onClick={() => navigate("/admin")}>
                <ShieldCheck size={18} /> {t("home.adminPanel")}
              </button>
            )}
          </nav>
        </div>

        {/* Account links at the bottom of the sidebar */}
        <div className="cz-account-links">
          <small>Account</small>
          <button className={`cz-nav-item ${activeTab === "profile" ? "active" : ""}`} onClick={() => setActiveTab("profile")}>
            <UserCog size={18} /> Profile Settings
          </button>
          <button className={`cz-nav-item ${activeTab === "privacy" ? "active" : ""}`} onClick={() => setActiveTab("privacy")}>
            <FileText size={18} /> Privacy Policy
          </button>
        </div>
      </aside>

      {/* ================= MAIN CONTENT AREA ================= */}
      <main className="cz-main-area">
        
        {/* TOP HEADER BAR */}
        <header className="cz-topbar">
          <TopBarInfo
            title={inAssessments ? t("assess.nav") : PAGE_TITLES[activeTab] || t(`home.${activeTab}`)}
            dashData={dashData}
            totalProblems={problems.length}
          />

          <div className="cz-topbar-actions">
            {(activeTab === "overview" || activeTab === "problems") && (
              <button
                className="cz-promo-btn"
                onClick={openRandomProblem}
                disabled={!problems.length}
                style={{ width: "auto", marginTop: 0, display: "flex", alignItems: "center", gap: "8px" }}
              >
                <Shuffle size={16} /> Random Problem
              </button>
            )}
            <button className="cz-theme-toggle" onClick={() => setLightMode(!lightMode)} title={t("home.toggleTheme")}>
              <Sun size={16} color={!lightMode ? "#38bdf8" : "#f59e0b"} />
              <Moon size={16} color={lightMode ? "#3b82f6" : "#64748b"} />
            </button>

            <div style={{ position: "relative", cursor: "pointer" }} onClick={() => setActiveTab("submissions")}>
              <Bell size={20} color={lightMode ? "#475569" : "#cbd5e1"} />
              <span style={{
                position: "absolute", top: "-6px", right: "-6px", background: "#ef4444",
                color: "#fff", fontSize: "10px", fontWeight: 800, borderRadius: "50%", padding: "2px 5px"
              }}>
                {dashData.totalSubmissions}
              </span>
            </div>

            <div className="cz-user-pill" onClick={() => setActiveTab("profile")}>
              <div className="cz-avatar">{initials}</div>
              <span style={{ fontWeight: 600, fontSize: "14px", color: "#fff" }}>{user?.name || t("home.coder")}</span>
            </div>

            <button
              onClick={handleLogout}
              title={t("nav.logout")}
              style={{
                background: "rgba(239, 68, 68, 0.15)", color: "#fca5a5",
                border: "1px solid rgba(239, 68, 68, 0.4)", borderRadius: "999px",
                padding: "8px 14px", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", fontWeight: 600
              }}
            >
              <LogOut size={15} /> {t("nav.logout")}
            </button>
          </div>
        </header>

        {inAssessments && <AssessmentsModule />}

        {/* ================= TAB 1: OVERVIEW DASHBOARD ================= */}
        {activeTab === "overview" && (
          <>
            {/* 4 Stat Cards */}
            <section className="cz-stats-grid">
              <div className="cz-stat-card purple">
                <div className="cz-stat-top">
                  <div className="cz-stat-icon" style={{ background: "rgba(139, 92, 246, 0.25)", color: "#c4b5fd" }}>
                    <CheckSquare size={22} />
                  </div>
                  <div>
                    <div style={{ fontSize: "13px", color: "#cbd5e1", fontWeight: 600 }}>{t("home.solvedProblems")}</div>
                    <div className="cz-stat-value">{dashData.solvedCount}</div>
                  </div>
                </div>
                <div className="cz-stat-sub">↑ {problems.length ? Math.round((dashData.solvedCount / problems.length) * 100) : 0}% {t("home.ofProblemBank")}</div>
              </div>

              <div className="cz-stat-card teal">
                <div className="cz-stat-top">
                  <div className="cz-stat-icon" style={{ background: "rgba(20, 184, 166, 0.25)", color: "#5eead4" }}>
                    <Clock size={22} />
                  </div>
                  <div>
                    <div style={{ fontSize: "13px", color: "#cbd5e1", fontWeight: 600 }}>{t("home.submissions")}</div>
                    <div className="cz-stat-value">{dashData.totalSubmissions}</div>
                  </div>
                </div>
                <div className="cz-stat-sub">↑ {t("home.totalCodeExecutions")}</div>
              </div>

              <div className="cz-stat-card amber">
                <div className="cz-stat-top">
                  <div className="cz-stat-icon" style={{ background: "rgba(245, 158, 11, 0.25)", color: "#fcd34d" }}>
                    <Star size={22} />
                  </div>
                  <div>
                    <div style={{ fontSize: "13px", color: "#cbd5e1", fontWeight: 600 }}>{t("home.totalPoints")}</div>
                    <div className="cz-stat-value">{dashData.totalPoints}</div>
                  </div>
                </div>
                <div className="cz-stat-sub">↑ {t("home.earnedPoints")}</div>
              </div>

              <div className="cz-stat-card blue">
                <div className="cz-stat-top">
                  <div className="cz-stat-icon" style={{ background: "rgba(56, 189, 248, 0.25)", color: "#7dd3fc" }}>
                    <Award size={22} />
                  </div>
                  <div>
                    <div style={{ fontSize: "13px", color: "#cbd5e1", fontWeight: 600 }}>{t("home.rank")}</div>
                    <div className="cz-stat-value">{dashData.rank}</div>
                  </div>
                </div>
                <div className="cz-stat-sub">
                  {dashData.totalPoints > 0 ? t("home.globalStanding") : t("home.justStarting")}
                </div>
              </div>
            </section>

            {/* Quick actions */}
            <QuickActions go={setActiveTab} navigate={navigate} />

            {/* Lower Grid: Submissions by Runtime & Your Progress */}
            <section className="cz-lower-grid">
              
              {/* Left: submissions per language */}
              <RuntimeUsage dashData={dashData} />

              {/* Right: your progress (replaces the old sample "Live Arenas" list) */}
              <DifficultyProgress dashData={dashData} problems={problems} />

            </section>

            {/* More: activity, recent submissions, recommendations, top coders */}
            <DashboardExtras dashData={dashData} problems={problems} myId={user?.id ?? null} go={setActiveTab} navigate={navigate} />
          </>
        )}

        {/* ================= TAB 2: PROBLEMS BANK ================= */}
        {activeTab === "problems" && (
          <ProblemsTab
            problems={problems}
            solvedIds={dashData.solvedProblemIds}
            search={searchQuery}
            onSearchChange={setSearchQuery}
          />
        )}

        {/* ================= TAB: COMPETITIONS ================= */}
        {activeTab === "competitions" && <CompetitionsPanel />}

        {/* ================= TAB 3: SUBMISSIONS HISTORY ================= */}
        {activeTab === "submissions" && <SubmissionsDashboard />}

        {/* ================= TAB 4: LEADERBOARD ================= */}
        {activeTab === "leaderboard" && <LeaderboardTab allTimeRows={dashData.leaderboard} />}

        {activeTab === "certifications" && <CertificationsTab />}

        {/* ================= TAB 6: ANALYTICS ================= */}
        {activeTab === "analytics" && <AnalyticsTab dashData={dashData} problems={problems} />}

        {activeTab === "privacy" && <PrivacyPolicy />}

        {/* ================= TAB 7: SETTINGS ================= */}
        {activeTab === "settings" && <AppSettings user={user} onLogout={handleLogout} />}

        {/* ================= PROFILE SETTINGS ================= */}
        {activeTab === "profile" && (
          <SettingsTab user={user} onNameChange={handleNameChange} dashData={dashData} problems={problems} />
        )}

      </main>

      {prefs.showAssistant && <ChatBot user={user} dashData={dashData} problems={problems} onOpenTab={setActiveTab} />}
    </div>
  );
}