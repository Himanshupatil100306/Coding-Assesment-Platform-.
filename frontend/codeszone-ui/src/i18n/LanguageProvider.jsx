import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import api from "../services/api";
import translations, { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } from "./translations";
import { LanguageContext } from "./LanguageContext";

const STORAGE_KEY = "language";
const CACHE_PREFIX = "i18n-cache:";

// Small string hash. The browser cache of machine-translated text is keyed by the
// hash of the English dictionary, so it is dropped automatically when English changes.
function hashString(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return String(h);
}

const EN_VERSION = hashString(JSON.stringify(translations[DEFAULT_LANGUAGE]));

function readCache(code) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + code);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed.version === EN_VERSION ? parsed.dict : null;
  } catch {
    return null;
  }
}

function writeCache(code, dict) {
  try {
    localStorage.setItem(CACHE_PREFIX + code, JSON.stringify({ version: EN_VERSION, dict }));
  } catch {
    // storage full / unavailable - translations still work for this session
  }
}

// Asks the backend (which calls the Google Cloud Translation API) to translate the whole
// English dictionary. Plain axios is used on purpose so no login token is attached:
// the endpoint is public and must also work on the login page.
// In-flight requests are shared so React StrictMode / quick switching never double-fetches.
const inflight = new Map();

// The backend accepts at most 600 texts and 60,000 characters per request, and the English dictionary is now
// bigger than that, so it is sent in several smaller requests and the answers are merged.
const MAX_BATCH_ENTRIES = 300;
const MAX_BATCH_CHARS = 30000;

function splitIntoBatches(texts) {
  const batches = [];
  let current = {};
  let count = 0;
  let chars = 0;
  Object.entries(texts).forEach(([key, value]) => {
    const length = String(value).length;
    if (count > 0 && (count >= MAX_BATCH_ENTRIES || chars + length > MAX_BATCH_CHARS)) {
      batches.push(current);
      current = {};
      count = 0;
      chars = 0;
    }
    current[key] = value;
    count += 1;
    chars += length;
  });
  if (count > 0) batches.push(current);
  return batches;
}

function loadDictionary(code) {
  if (!inflight.has(code)) {
    const request = Promise.all(
      splitIntoBatches(translations[DEFAULT_LANGUAGE]).map((texts) =>
        axios.post(`${api.defaults.baseURL}/translate`, { target: code, texts })
      )
    )
      .then((responses) => {
        const parts = responses.map((res) => res.data?.translations);
        if (parts.some((part) => !part || typeof part !== "object")) throw new Error("Empty translation response");
        const dict = Object.assign({}, ...parts);
        writeCache(code, dict);
        return dict;
      })
      .finally(() => inflight.delete(code));
    inflight.set(code, request);
  }
  return inflight.get(code);
}

function getInitialLanguage() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && SUPPORTED_LANGUAGES.some((l) => l.code === saved)) return saved;
  } catch {
    // localStorage unavailable - fall through to default
  }
  return DEFAULT_LANGUAGE;
}

export default function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(getInitialLanguage);
  const [fetched, setFetched] = useState({}); // code -> dictionary translated by Google this session
  const [failed, setFailed] = useState({}); // code -> true when auto-translation failed

  const setLanguage = useCallback((code) => {
    if (!SUPPORTED_LANGUAGES.some((l) => l.code === code)) return;
    setLanguageState(code);
    setFailed((prev) => (prev[code] ? { ...prev, [code]: false } : prev)); // allow a retry
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // ignore storage errors
    }
  }, []);

  // Hand-written languages (en, hi) come from translations.js; the rest are machine-translated.
  const isStatic = Boolean(translations[language]);
  const cached = useMemo(() => (isStatic ? null : readCache(language)), [language, isStatic]);
  const dict = isStatic ? translations[language] : (fetched[language] ?? cached ?? null);
  const needsFetch = !isStatic && !dict && !failed[language];

  useEffect(() => {
    if (!needsFetch) return undefined;
    let cancelled = false;
    const code = language;
    loadDictionary(code)
      .then((result) => {
        if (!cancelled) setFetched((prev) => ({ ...prev, [code]: result }));
      })
      .catch((err) => {
        // Keep the server's message (e.g. "Translation service is not configured") for the language picker.
        const reason = err?.response?.data?.message || err?.message || true;
        if (!cancelled) setFailed((prev) => ({ ...prev, [code]: reason }));
      });
    return () => {
      cancelled = true;
    };
  }, [needsFetch, language]);

  // Keep <html lang / dir> in sync (accessibility, font selection, right-to-left scripts)
  useEffect(() => {
    const meta = SUPPORTED_LANGUAGES.find((l) => l.code === language);
    document.documentElement.lang = language;
    document.documentElement.dir = meta?.rtl ? "rtl" : "ltr";
  }, [language]);

  // t("key", { name: "x" }) -> translated string, falls back to English, then to the key.
  const t = useCallback(
    (key, vars) => {
      let text = dict?.[key] ?? translations[DEFAULT_LANGUAGE][key] ?? key;
      if (vars) {
        Object.entries(vars).forEach(([k, v]) => {
          text = text.split(`{${k}}`).join(String(v));
        });
      }
      return text;
    },
    [dict]
  );

  // te("difficulty", "EASY") -> translated enum label, or the raw value if unknown.
  const te = useCallback(
    (group, value) => dict?.[`${group}.${value}`] ?? translations[DEFAULT_LANGUAGE][`${group}.${value}`] ?? value,
    [dict]
  );

  const loading = needsFetch;
  const translationFailed = Boolean(failed[language]);
  const translationError = typeof failed[language] === "string" ? failed[language] : "";

  const value = useMemo(
    () => ({ language, setLanguage, t, te, loading, translationFailed, translationError }),
    [language, setLanguage, t, te, loading, translationFailed, translationError]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
