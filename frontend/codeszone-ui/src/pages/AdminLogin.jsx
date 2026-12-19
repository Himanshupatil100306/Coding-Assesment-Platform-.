import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";

export default function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const { t } = useLanguage();

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const res = await api.post("/auth/login", { email, password });
      if (res.data.role !== "ADMIN") {
        setError(t("auth.accessDenied"));
        return;
      }
      localStorage.setItem("token", res.data.token);
      localStorage.setItem("user", JSON.stringify(res.data));
      navigate("/admin");
    } catch (err) {
      setError(err.response?.data?.message || t("auth.invalidAdminCredentials"));
    }
  };

  return (
    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "88vh", background: "#0f172a", color: "#fff" }}>
      <form onSubmit={handleAdminLogin} style={{
        background: "#1e293b", padding: "32px", borderRadius: "8px", width: "360px",
        display: "flex", flexDirection: "column", gap: "15px", border: "1px solid #facc15"
      }}>
        <h2 style={{ margin: 0, color: "#facc15" }}>{t("adminLogin.title")}</h2>
        <p style={{ margin: 0, fontSize: "13px", color: "#94a3b8" }}>
          {t("adminLogin.desc")}
        </p>
        {error && <div style={{ background: "#7f1d1d", color: "#fca5a5", padding: "10px", borderRadius: "4px", fontSize: "14px" }}>{error}</div>}
        <input
          type="email" placeholder={t("adminLogin.emailPlaceholder")} value={email}
          onChange={(e) => setEmail(e.target.value)} required
          style={{ padding: "10px", borderRadius: "4px", border: "1px solid #334155", background: "#0f172a", color: "#fff" }}
        />
        <input
          type="password" placeholder={t("auth.adminPassword")} value={password}
          onChange={(e) => setPassword(e.target.value)} required
          style={{ padding: "10px", borderRadius: "4px", border: "1px solid #334155", background: "#0f172a", color: "#fff" }}
        />
        <button type="submit" style={{ padding: "10px", background: "#facc15", color: "#0f172a", fontWeight: "bold", border: "none", borderRadius: "4px", cursor: "pointer" }}>
          {t("adminLogin.submit")}
        </button>
        <p style={{ fontSize: "13px", color: "#94a3b8", margin: 0, textAlign: "center" }}>
          {t("adminLogin.notAdmin")} <Link to="/login" style={{ color: "#38bdf8" }}>{t("adminLogin.goUserLogin")}</Link>
        </p>
      </form>
    </div>
  );
}