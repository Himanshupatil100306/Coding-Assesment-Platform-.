import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Mail, Send, ArrowLeft } from "lucide-react";
import api from "../services/api";
import "./Login.css";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage("");
    setError("");
    setLoading(true);
    try {
      const res = await api.post("/auth/forgot-password", { email });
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
          <h2 className="cz-welcome-title" style={{ marginTop: 0 }}>Forgot your password? 🔑</h2>
          <p style={{ color: "#64748b", fontSize: "13px", marginBottom: "20px" }}>
            Enter your email and we will send you a reset link.
          </p>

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

          <div className="cz-input-group">
            <Mail size={18} className="cz-input-icon" />
            <input
              type="email"
              className="cz-pill-input"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="cz-submit-btn" disabled={loading}>
            <Send size={18} />
            {loading ? "Sending..." : "Send reset link"}
          </button>
        </form>

        <div className="cz-footer-text">
          <Link to="/login" className="cz-footer-link"><ArrowLeft size={14} /> Back to login</Link>
        </div>
      </div>
    </div>
  );
}
