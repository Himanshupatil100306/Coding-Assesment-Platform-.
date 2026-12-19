import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Home as HomeIcon, Code2, Users as UsersIcon, Zap, Sun, Moon, LogOut,
  ShieldCheck, Star, Award, Trophy, Lightbulb, ArrowLeft
} from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import useLightMode from "../services/theme";
import AdminCompetitions from "../components/AdminCompetitions";
import AdminHintsEditorials from "../components/AdminHintsEditorials";
import BrandIcon from "../components/BrandIcon";
import AdminAddProblem from "../components/AdminAddProblem";
import AdminOrganizers from "../components/AdminOrganizers";
import AdminCertifications from "../components/AdminCertifications";
import AdminOverview from "../components/AdminOverview";
import AdminUsers from "../components/AdminUsers";
import AdminProblems from "../components/AdminProblems";
import "../components/TopBarInfo.css"; // same top bar as the user dashboard
import "./Home.css"; // reuse the user dashboard look & feel
import "./SidebarPolish.css";

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { t, language } = useLanguage();

  const [user] = useState(() => {
    const str = localStorage.getItem("user");
    return str ? JSON.parse(str) : null;
  });

  const [activeTab, setActiveTab] = useState("overview"); // overview | add | problems | users
  const [lightMode, setLightMode] = useLightMode();

  const [problems, setProblems] = useState([]);
  const [users, setUsers] = useState([]);
  const [editing, setEditing] = useState(null); // the problem being edited

  const openEditor = async (id) => {
    try {
      // loaded fresh, with every test case including the hidden ones
      const res = await api.get(`/problems/${id}`);
      setEditing(res.data);
    } catch (err) {
      window.alert(err.response?.data?.message || t("comp.err.generic"));
    }
  };

  const fetchAdminData = () => {
    api.get("/problems").then((res) => setProblems(res.data));
    api.get("/admin/users").then((res) => setUsers(res.data)).catch(() => {});
  };

  useEffect(() => {
    fetchAdminData();
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    sessionStorage.removeItem("cz-new-problem-draft");
    navigate("/login");
  };

  const initials = user?.name
    ? user.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
    : "AD";
  const activeUsers = users.filter((u) => u.active).length;

  const titles = {
    overview: t("home.overview"),
    add: t("admin.addNav"),
    problems: t("home.problems"),
    users: t("home.users"),
    competitions: t("admin.manageCompetitions"),
    learn: t("learn.nav"),
    organizers: t("org.adminNav"),
    certifications: "Certifications"
  };

  return (
    <div className={`cz-dash-layout ${lightMode ? "light-mode" : ""}`}>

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
            <button className={`cz-nav-item ${activeTab === "add" ? "active" : ""}`} onClick={() => setActiveTab("add")}>
              <Zap size={18} /> {t("admin.addNav")}
            </button>
            <button className={`cz-nav-item ${activeTab === "problems" ? "active" : ""}`} onClick={() => setActiveTab("problems")}>
              <Code2 size={18} /> {t("home.problems")}
            </button>
            <button className={`cz-nav-item ${activeTab === "users" ? "active" : ""}`} onClick={() => setActiveTab("users")}>
              <UsersIcon size={18} /> {t("home.users")}
            </button>
            <button className={`cz-nav-item ${activeTab === "competitions" ? "active" : ""}`} onClick={() => setActiveTab("competitions")}>
              <Trophy size={18} /> {t("admin.manageCompetitions")}
            </button>
            <button className={`cz-nav-item ${activeTab === "learn" ? "active" : ""}`} onClick={() => setActiveTab("learn")}>
              <Lightbulb size={18} /> {t("learn.nav")}
            </button>
            <button className={`cz-nav-item ${activeTab === "organizers" ? "active" : ""}`} onClick={() => setActiveTab("organizers")}>
              <ShieldCheck size={18} /> {t("org.adminNav")}
            </button>
            <button className={`cz-nav-item ${activeTab === "certifications" ? "active" : ""}`} onClick={() => setActiveTab("certifications")}>
              <Award size={18} /> Certifications
            </button>
            <button className="cz-nav-item" style={{ color: "#facc15" }} onClick={() => navigate("/home")}>
              <ShieldCheck size={18} /> {t("admin.userDashboard")}
            </button>
          </nav>
        </div>

        <div className="cz-sidebar-promo">
          <svg width="80" height="80" viewBox="0 0 200 200" style={{ filter: "drop-shadow(0 0 14px rgba(56, 189, 248, 0.7))" }}>
            <ellipse cx="100" cy="105" rx="90" ry="36" transform="rotate(-25 100 105)" stroke="#38bdf8" strokeWidth="4" fill="none" />
            <polygon points="100,30 165,68 100,105 35,68" fill="#38bdf8" fillOpacity="0.8" stroke="#e0f2fe" strokeWidth="2" />
            <polygon points="35,68 100,105 100,175 35,138" fill="#2563eb" fillOpacity="0.85" stroke="#7dd3fc" strokeWidth="2" />
            <polygon points="100,105 165,68 165,138 100,175" fill="#7c3aed" fillOpacity="0.85" stroke="#d8b4fe" strokeWidth="2" />
          </svg>
          <div style={{ fontWeight: 700, fontSize: "14px", marginTop: "6px", color: "#fff" }}>
            {t("home.adminPanel")}
          </div>
          <div style={{ fontSize: "11px", color: "#94a3b8", marginTop: "4px" }}>
            {t("admin.panelSub")}
          </div>
          <button className="cz-promo-btn" onClick={() => setActiveTab("add")}>
            {t("admin.addNav")}
          </button>
        </div>
      </aside>

      {/* ================= MAIN CONTENT AREA ================= */}
      <main className="cz-main-area">

        {/* TOP HEADER BAR */}
        <header className="cz-topbar">
          <div className="cz-tb-title">
            <small>CodeZone /</small>
            <strong>{titles[activeTab]}</strong>
            <span>{new Date().toLocaleDateString(language, { weekday: "long", day: "numeric", month: "long" })}</span>
          </div>

          <div className="cz-tb-chips">
            <div className="cz-tb-chip">
              <Code2 size={18} color="#3b82f6" aria-hidden="true" />
              <div><strong>{problems.length}</strong><small>{t("home.problems")}</small></div>
            </div>
            <div className="cz-tb-chip">
              <Star size={18} color="#f97316" aria-hidden="true" />
              <div><strong>{activeUsers}</strong><small>{t("admin.activeUsers")}</small></div>
            </div>
            <div className="cz-tb-chip">
              <UsersIcon size={18} color="#10b981" aria-hidden="true" />
              <div><strong>{users.length - activeUsers}</strong><small>{t("admin.blockedUsers")}</small></div>
            </div>
          </div>

          <div className="cz-topbar-actions">
            <button className="cz-theme-toggle" onClick={() => setLightMode(!lightMode)} title={t("home.toggleTheme")}>
              <Sun size={16} color={!lightMode ? "#38bdf8" : "#f59e0b"} />
              <Moon size={16} color={lightMode ? "#3b82f6" : "#64748b"} />
            </button>

            <div className="cz-user-pill">
              <div className="cz-avatar">{initials}</div>
              <span style={{ fontWeight: 600, fontSize: "14px", color: "#fff" }}>{user?.name || "Admin"}</span>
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

        {/* ================= TAB: OVERVIEW ================= */}
        {activeTab === "overview" && <AdminOverview problems={problems} users={users} go={setActiveTab} />}

        {/* ================= TAB: ADD PROBLEM ================= */}
        {/* kept mounted so a half-written problem survives switching tabs */}
        <div hidden={activeTab !== "add"}>
          <h2 style={{ marginTop: 0 }}>{t("admin.addTitle")}</h2>
          <AdminAddProblem problems={problems} onSaved={fetchAdminData} />
        </div>

        {/* ================= TAB: MANAGE PROBLEMS ================= */}
        {/* kept mounted so unsaved changes survive switching tabs */}
        {editing && (
          <div hidden={activeTab !== "problems"}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", marginBottom: "16px" }}>
              <h2 style={{ margin: 0 }}>Edit problem: {editing.title}</h2>
              <button
                type="button"
                onClick={() => window.confirm("Leave without saving your changes?") && setEditing(null)}
                className="cz-back-btn"
              >
                <ArrowLeft size={16} aria-hidden="true" /> Back to problems
              </button>
            </div>
            <AdminAddProblem key={editing.id} editing={editing} problems={problems} onSaved={() => { setEditing(null); fetchAdminData(); }} />
          </div>
        )}

        {activeTab === "problems" && !editing && (
          <AdminProblems problems={problems} onAdd={() => setActiveTab("add")} onEdit={openEditor} onChanged={fetchAdminData} />
        )}

        {/* ================= TAB: MANAGE COMPETITIONS ================= */}
        {activeTab === "competitions" && <AdminCompetitions />}

        {/* ================= TAB: HINTS & EDITORIALS ================= */}
        {activeTab === "learn" && <AdminHintsEditorials problems={problems} />}

        {/* ================= TAB: ORGANIZER REQUESTS ================= */}
        {activeTab === "organizers" && <AdminOrganizers />}

        {/* ================= TAB: CERTIFICATIONS ================= */}
        {activeTab === "certifications" && <AdminCertifications />}

        {/* ================= TAB: MANAGE USERS ================= */}
        {activeTab === "users" && <AdminUsers onChanged={fetchAdminData} />}

      </main>
    </div>
  );
}
