import React, { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Lock, KeyRound, ArrowLeft } from "lucide-react";
import api from "../services/api";
import "./Login.css";

export default function ResetPassword() {
  const { token } = useParams();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      const res = await api.post("/auth/reset-password", { token, password });
      setMessage(res.data.message);
    } catch (err) {
      setError(err.response?.data?.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="cz-auth-wrapper">
      <div className="cz-auth-card" style={{ width: "460px", minHeight: "auto", flexDirection: "column", padding: "42px 40px", boxSizing: "border-box" }}>
        <form onSubmit={handleSubmit}>
          <h2 className="cz-welcome-title" style={{ marginTop: 0 }}>Set a new password 🔒</h2>

          {message && (
            <div role="status" style={{ background: "#dcfce7", color: "#166534", padding: "10px 14px", borderRadius: "10px", fontSize: "13px", marginBottom: "14px" }}>
              {message}
            </div>
          )}
          {error && (
            <div role="alert" style={{ background: "#fee2e2", color: "#b91c1c", padding: "10px 14px", borderRadius: "10px", fontSize: "13px", marginBottom: "14px" }}>
              {error}
            </div>
          )}

          {!message && (
            <>
              <div className="cz-input-group">
                <Lock size={18} className="cz-input-icon" />
                <input
                  type="password"
                  className="cz-pill-input"
                  placeholder="New password (at least 8 characters)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={8}
                  required
                />
              </div>
              <div className="cz-input-group">
                <Lock size={18} className="cz-input-icon" />
                <input
                  type="password"
                  className="cz-pill-input"
                  placeholder="Confirm new password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  minLength={8}
                  required
                />
              </div>
              <button type="submit" className="cz-submit-btn" disabled={loading}>
                <KeyRound size={18} />
                {loading ? "Saving..." : "Reset password"}
              </button>
            </>
          )}
        </form>

        <div className="cz-footer-text">
          <Link to="/forgot-password" className="cz-footer-link">Request a new link</Link>
          {" · "}
          <Link to="/login" className="cz-footer-link"><ArrowLeft size={14} /> Back to login</Link>
        </div>
      </div>
    </div>
  );
}
