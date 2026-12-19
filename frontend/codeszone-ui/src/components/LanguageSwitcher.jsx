import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Languages, Search } from "lucide-react";
import useLanguage from "../i18n/useLanguage";
import { SUPPORTED_LANGUAGES } from "../i18n/translations";

// Floating language picker. Rendered once in App so it is available on every page
// (including login/register where the Navbar is hidden). English and Hindi are built in;
// the other languages are translated through the Google Translation API (via the backend).
// With 100 languages a plain <select> is awkward, so this is a searchable list.
export default function LanguageSwitcher() {
  const { language, setLanguage, t, loading, translationFailed, translationError } = useLanguage();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef(null);

  const current = SUPPORTED_LANGUAGES.find((l) => l.code === language) || SUPPORTED_LANGUAGES[0];

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SUPPORTED_LANGUAGES;
    return SUPPORTED_LANGUAGES.filter(
      (l) =>
        l.label.toLowerCase().includes(q) ||
        l.name.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
    );
  }, [query]);

  const choose = (code) => {
    setLanguage(code);
    setOpen(false);
    setQuery("");
  };

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={t("lang.label")}
      style={{ position: "fixed", right: "16px", bottom: "16px", zIndex: 9999, direction: "ltr" }}
    >
      {open && (
        <div
          style={{
            position: "absolute", right: 0, bottom: "52px", width: "270px",
            background: "rgba(15, 23, 42, 0.98)", border: "1px solid #334155", borderRadius: "14px",
            boxShadow: "0 8px 28px rgba(0, 0, 0, 0.55)", overflow: "hidden"
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "10px 12px", borderBottom: "1px solid #1e293b" }}>
            <Search size={15} color="#94a3b8" aria-hidden="true" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`${t("lang.label")} (${SUPPORTED_LANGUAGES.length})`}
              aria-label={t("lang.label")}
              style={{
                flex: 1, background: "transparent", border: "none", outline: "none",
                color: "#e2e8f0", fontSize: "14px"
              }}
            />
          </div>
          <div role="listbox" aria-label={t("lang.label")} style={{ maxHeight: "340px", overflowY: "auto" }}>
            {filtered.map((l) => {
              const active = l.code === language;
              return (
                <button
                  key={l.code}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => choose(l.code)}
                  style={{
                    display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%",
                    gap: "10px", padding: "8px 14px", border: "none", cursor: "pointer", textAlign: "left",
                    background: active ? "#0c4a6e" : "transparent", color: "#e2e8f0", fontSize: "14px"
                  }}
                >
                  <span dir={l.rtl ? "rtl" : "ltr"} style={{ fontWeight: 600 }}>{l.label}</span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "#94a3b8", fontSize: "12px" }}>
                    {l.name}
                    {active && <Check size={14} color="#38bdf8" aria-hidden="true" />}
                  </span>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div style={{ padding: "14px", color: "#94a3b8", fontSize: "13px" }}>No language found</div>
            )}
          </div>
        </div>
      )}

      <div
        style={{
          display: "flex", alignItems: "center", gap: "8px",
          background: "rgba(15, 23, 42, 0.92)", border: "1px solid #334155",
          borderRadius: "999px", padding: "6px 8px 6px 12px",
          boxShadow: "0 4px 18px rgba(0, 0, 0, 0.45)", backdropFilter: "blur(6px)"
        }}
      >
        <Languages size={16} color="#38bdf8" aria-hidden="true" />
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={t("lang.label")}
          style={{
            border: "none", cursor: "pointer", borderRadius: "999px",
            padding: "5px 12px", fontSize: "13px", fontWeight: 700,
            background: "#38bdf8", color: "#0f172a", outline: "none"
          }}
        >
          {current.label} ▾
        </button>
        {loading && (
          <span role="status" style={{ fontSize: "12px", color: "#cbd5e1", paddingRight: "6px" }}>
            Translating…
          </span>
        )}
        {translationFailed && (
          <span
            role="alert"
            title={translationError}
            style={{ fontSize: "12px", color: "#fca5a5", paddingRight: "6px", maxWidth: "220px" }}
          >
            {translationError || "Translation unavailable"}
          </span>
        )}
      </div>
    </div>
  );
}
