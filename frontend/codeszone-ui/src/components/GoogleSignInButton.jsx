import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";

// Set in frontend/codeszone-ui/.env.local:  VITE_GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const SCRIPT = "https://accounts.google.com/gsi/client";

function loadGoogleScript() {
  if (window.google?.accounts?.id) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let script = document.querySelector(`script[src="${SCRIPT}"]`);
    if (!script) {
      script = document.createElement("script");
      script.src = SCRIPT;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", resolve, { once: true });
    script.addEventListener("error", reject, { once: true });
  });
}

/** "Continue with Google": works on both the sign-in and the create-account screens. Hidden until a client ID is set. */
export default function GoogleSignInButton() {
  const box = useRef(null);
  const navigate = useNavigate();
  const [error, setError] = useState("");

  useEffect(() => {
    if (!CLIENT_ID) return undefined;
    let cancelled = false;
    loadGoogleScript()
      .then(() => {
        if (cancelled || !box.current) return;
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: async ({ credential }) => {
            setError("");
            try {
              const res = await api.post("/auth/google", { credential });
              localStorage.setItem("token", res.data.token);
              localStorage.setItem("user", JSON.stringify(res.data));
              navigate(res.data.role === "ADMIN" ? "/admin" : "/home");
            } catch (err) {
              const status = err.response?.status;
              setError(err.response?.data?.message
                || (status ? `Google sign-in failed (server answered ${status}). Restart the backend.` : "Cannot reach the server. Is the backend running on port 8080?"));
            }
          },
        });
        window.google.accounts.id.renderButton(box.current, {
          theme: "outline", size: "large", shape: "pill", text: "continue_with", width: 340,
        });
      })
      .catch(() => {
        if (!cancelled) setError("Could not load Google sign-in. Check your internet connection.");
      });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  if (!CLIENT_ID) return null;

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "16px 0", color: "#94a3b8", fontSize: 12 }}>
        <span style={{ flex: 1, height: 1, background: "#e2e8f0" }} />
        or
        <span style={{ flex: 1, height: 1, background: "#e2e8f0" }} />
      </div>
      <div ref={box} style={{ display: "flex", justifyContent: "center", minHeight: 44 }} />
      {error && (
        <div role="alert" style={{ background: "#fee2e2", color: "#b91c1c", padding: "10px 14px", borderRadius: "10px", fontSize: "13px", marginTop: "12px" }}>
          {error}
        </div>
      )}
    </div>
  );
}
