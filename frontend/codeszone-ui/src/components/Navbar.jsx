import React from "react";
import { Link, useNavigate } from "react-router-dom";
import useLanguage from "../i18n/useLanguage";

export default function Navbar() {
  const navigate = useNavigate();
  const { t, te } = useLanguage();
  const userStr = localStorage.getItem("user");
  const user = userStr ? JSON.parse(userStr) : null;

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/");
  };

  return (
    <nav style={{
      display: "flex", justifyContent: "space-between", alignItems: "center",
      padding: "14px 30px", background: "#1e293b", color: "#fff", borderBottom: "1px solid #334155"
    }}>
      <div style={{ display: "flex", gap: "24px", alignItems: "center" }}>
        <Link to="/" style={{ color: "#38bdf8", fontSize: "20px", fontWeight: "bold", textDecoration: "none" }}>
          CodesZone
        </Link>
        <Link to="/" style={{ color: "#e2e8f0", textDecoration: "none" }}>{t("nav.home")}</Link>
        {user && (
          <Link to="/problems" style={{ color: "#e2e8f0", textDecoration: "none" }}>{t("nav.problems")}</Link>
        )}
        {user?.role === "ADMIN" && (
          <Link to="/admin" style={{ color: "#facc15", fontWeight: "bold", textDecoration: "none" }}>
            {t("nav.adminPanel")}
          </Link>
        )}
      </div>

      <div style={{ display: "flex", gap: "14px", alignItems: "center" }}>
        {user ? (
          <>
            <span style={{ color: "#94a3b8", fontSize: "14px" }}>
              {user.name} ({te("role", user.role)})
            </span>
            <button onClick={handleLogout} style={{
              background: "#ef4444", color: "#fff", border: "none", padding: "6px 14px", borderRadius: "6px", cursor: "pointer"
            }}>
              {t("nav.logout")}
            </button>
          </>
        ) : (
          <>
            <Link to="/login" style={{ color: "#38bdf8", textDecoration: "none", fontWeight: "bold" }}>
              {t("nav.userLogin")}
            </Link>
            <Link to="/register" style={{
              background: "#38bdf8", color: "#0f172a", padding: "6px 14px", borderRadius: "6px", textDecoration: "none", fontWeight: "bold"
            }}>
              {t("nav.register")}
            </Link>
            <Link to="/admin-login" style={{
              background: "transparent", color: "#facc15", border: "1px solid #facc15",
              padding: "5px 14px", borderRadius: "6px", textDecoration: "none", fontWeight: "bold"
            }}>
              {t("nav.adminLogin")}
            </Link>
          </>
        )}
      </div>
    </nav>
  );
}