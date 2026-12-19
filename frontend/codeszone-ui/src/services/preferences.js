// Personal preferences for this browser (code editor, assistant). They are saved in the browser,
// so they survive page changes and refreshes, and a change shows up everywhere straight away.
import { useSyncExternalStore } from "react";

const KEY = "cz-preferences";
export const LANGUAGES = [
  { key: "python", label: "Python" },
  { key: "java", label: "Java" },
  { key: "cpp", label: "C++" },
  { key: "javascript", label: "JavaScript" },
  { key: "csharp", label: "C#" },
  { key: "rust", label: "Rust" },
];
export const FONT_SIZE = { min: 12, max: 22 };
export const DEFAULTS = {
  defaultLanguage: "java",
  fontSize: 14,
  editorTheme: "auto", // auto follows the website theme | light | dark
  wordWrap: false,
  minimap: true,
  showAssistant: true,
};

// Anything unexpected in storage falls back to the default, so a broken value can never break the editor.
function clean(raw) {
  const p = raw && typeof raw === "object" ? raw : {};
  const size = Number(p.fontSize);
  return {
    defaultLanguage: LANGUAGES.some((l) => l.key === p.defaultLanguage) ? p.defaultLanguage : DEFAULTS.defaultLanguage,
    fontSize: Number.isFinite(size) ? Math.min(FONT_SIZE.max, Math.max(FONT_SIZE.min, Math.round(size))) : DEFAULTS.fontSize,
    editorTheme: ["auto", "light", "dark"].includes(p.editorTheme) ? p.editorTheme : DEFAULTS.editorTheme,
    wordWrap: typeof p.wordWrap === "boolean" ? p.wordWrap : DEFAULTS.wordWrap,
    minimap: typeof p.minimap === "boolean" ? p.minimap : DEFAULTS.minimap,
    showAssistant: typeof p.showAssistant === "boolean" ? p.showAssistant : DEFAULTS.showAssistant,
  };
}

function read() {
  try {
    return clean(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return { ...DEFAULTS };
  }
}

let current = read();
const listeners = new Set();

export function getPreferences() {
  return current;
}

export function setPreferences(patch) {
  current = clean({ ...current, ...patch });
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // storage unavailable: the change still applies until the page is refreshed
  }
  listeners.forEach((notify) => notify());
}

export function resetPreferences() {
  setPreferences({ ...DEFAULTS });
}

const subscribe = (notify) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};

export default function usePreferences() {
  return [useSyncExternalStore(subscribe, () => current), setPreferences];
}
