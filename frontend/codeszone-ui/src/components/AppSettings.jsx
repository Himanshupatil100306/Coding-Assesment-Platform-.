import React, { useState } from "react";
import { Bot, Code2, KeyRound, LogOut, Monitor, Moon, Palette, RotateCcw, Sun, Trash2 } from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import { SUPPORTED_LANGUAGES } from "../i18n/translations";
import useLightMode from "../services/theme";
import usePreferences, { FONT_SIZE, LANGUAGES, resetPreferences } from "../services/preferences";
import "./AppSettings.css";

const SAMPLE = `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        // read the input and print the answer
    }
}`;

function thisDevice() {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox"
    : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS"
    : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Unknown system";
  return `${browser} · ${os}`;
}

function Card({ icon: Icon, title, sub, danger, children }) {
  return (
    <section className={`cz-glass-panel cz-pr-card ${danger ? "danger" : ""}`}>
      <header>
        <span><Icon size={20} aria-hidden="true" /></span>
        <div><h3>{title}</h3><p>{sub}</p></div>
      </header>
      {children}
    </section>
  );
}

function Row({ label, hint, children }) {
  return (
    <div className="cz-pr-row">
      <div><strong>{label}</strong>{hint && <small>{hint}</small>}</div>
      <div className="cz-pr-control">{children}</div>
    </div>
  );
}

function Segmented({ label, value, options, onChange }) {
  return (
    <div className="cz-pr-seg" role="group" aria-label={label}>
      {options.map(([key, text, Icon]) => (
        <button type="button" key={key} className={value === key ? "active" : ""} aria-pressed={value === key} onClick={() => onChange(key)}>
          {Icon && <Icon size={15} aria-hidden="true" />} {text}
        </button>
      ))}
    </div>
  );
}

function Switch({ label, checked, onChange }) {
  return (
    <label className="cz-pr-switch">
      <input type="checkbox" role="switch" aria-label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden="true" />
    </label>
  );
}

function Message({ note }) {
  return note ? <div role="status" className={`cz-pr-msg ${note.ok ? "ok" : "bad"}`}>{note.text}</div> : null;
}

/** Settings: how CodeZone looks and behaves for you, plus security. Personal details are in Profile Settings. */
export default function AppSettings({ user, onLogout }) {
  const { language, setLanguage, loading, translationFailed, translationError } = useLanguage();
  const [lightMode, setLightMode] = useLightMode();
  const [prefs, setPrefs] = usePreferences();

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [passwordNote, setPasswordNote] = useState(null);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [deleteNote, setDeleteNote] = useState(null);
  const [resetNote, setResetNote] = useState(null);

  const previewLight = prefs.editorTheme === "auto" ? lightMode : prefs.editorTheme === "light";

  const resetBotPosition = () => {
    try {
      localStorage.removeItem("cz-bot-position");
    } catch {
      // nothing saved anyway
    }
    window.dispatchEvent(new Event("cz-bot-reset"));
    setResetNote({ ok: true, text: "Assistant position reset." });
  };

  const changePassword = async (e) => {
    e.preventDefault();
    if (next !== again) {
      setPasswordNote({ ok: false, text: "The new passwords do not match." });
      return;
    }
    try {
      await api.put("/dashboard/profile", { password: next, currentPassword: current });
      setCurrent("");
      setNext("");
      setAgain("");
      setPasswordNote({ ok: true, text: "Password changed." });
    } catch (err) {
      setPasswordNote({ ok: false, text: err.response?.data?.message || "Could not change the password." });
    }
  };

  const deleteAccount = async (e) => {
    e.preventDefault();
    try {
      await api.post("/account/deactivate", { email: confirmEmail });
      onLogout();
    } catch (err) {
      setDeleteNote({ ok: false, text: err.response?.data?.message || "Could not delete the account." });
    }
  };

  return (
    <div className="cz-pr">
      <div className="cz-pr-head">
        <h2>Settings</h2>
        <p>Choose how CodeZone looks and works for you. Your name, links and other personal details are in Profile Settings.</p>
      </div>

      <Card icon={Palette} title="Appearance" sub="Theme and language of the whole website">
        <Row label="Theme" hint="Also available as the sun and moon switch in the top bar">
          <Segmented label="Theme" value={lightMode ? "light" : "dark"} onChange={(key) => setLightMode(key === "light")}
            options={[["light", "Light", Sun], ["dark", "Dark", Moon]]} />
        </Row>
        <Row label="Language" hint={loading ? "Translating…" : translationFailed ? (translationError || "Translation is not available right now") : "Most text is translated automatically"}>
          <select value={language} onChange={(e) => setLanguage(e.target.value)} aria-label="Language">
            {SUPPORTED_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label} ({l.name})</option>)}
          </select>
        </Row>
      </Card>

      <Card icon={Code2} title="Code editor" sub="Used on every problem page">
        <Row label="Default language" hint="Each problem opens in this language">
          <select value={prefs.defaultLanguage} onChange={(e) => setPrefs({ defaultLanguage: e.target.value })} aria-label="Default language">
            {LANGUAGES.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
          </select>
        </Row>
        <Row label="Editor theme" hint="Auto follows the website theme">
          <Segmented label="Editor theme" value={prefs.editorTheme} onChange={(key) => setPrefs({ editorTheme: key })}
            options={[["auto", "Auto"], ["light", "Light", Sun], ["dark", "Dark", Moon]]} />
        </Row>
        <Row label="Font size" hint={`${prefs.fontSize}px`}>
          <input type="range" min={FONT_SIZE.min} max={FONT_SIZE.max} value={prefs.fontSize}
            onChange={(e) => setPrefs({ fontSize: Number(e.target.value) })} aria-label="Font size" />
        </Row>
        <Row label="Word wrap" hint="Long lines continue on the next line">
          <Switch label="Word wrap" checked={prefs.wordWrap} onChange={(value) => setPrefs({ wordWrap: value })} />
        </Row>
        <Row label="Minimap" hint="The small overview on the right of the editor">
          <Switch label="Minimap" checked={prefs.minimap} onChange={(value) => setPrefs({ minimap: value })} />
        </Row>
        <pre className={`cz-pr-preview ${previewLight ? "light" : "dark"}`} aria-label="Editor preview"
          style={{ fontSize: prefs.fontSize, whiteSpace: prefs.wordWrap ? "pre-wrap" : "pre" }}>{SAMPLE}</pre>
      </Card>

      <Card icon={Bot} title="Assistant" sub="The chat button at the bottom right">
        <Row label="Show the assistant" hint="Hide the chat button on all pages">
          <Switch label="Show the assistant" checked={prefs.showAssistant} onChange={(value) => setPrefs({ showAssistant: value })} />
        </Row>
        <Row label="Position" hint="Drag the button anywhere. This puts it back in the corner">
          <button type="button" className="cz-pr-btn" onClick={resetBotPosition}><RotateCcw size={15} /> Reset position</button>
        </Row>
        <Row label="All preferences" hint="Editor and assistant choices above">
          <button type="button" className="cz-pr-btn" onClick={() => { resetPreferences(); resetBotPosition(); setResetNote({ ok: true, text: "Preferences were reset to the defaults." }); }}>
            <RotateCcw size={15} /> Reset to defaults
          </button>
        </Row>
        <Message note={resetNote} />
      </Card>

      <Card icon={KeyRound} title="Security" sub="Your password and where you are signed in">
        <form className="cz-pr-form" onSubmit={changePassword}>
          <input type="password" required autoComplete="current-password" placeholder="Current password" aria-label="Current password"
            value={current} onChange={(e) => setCurrent(e.target.value)} />
          <input type="password" required minLength={8} autoComplete="new-password" placeholder="New password (8+ characters)" aria-label="New password"
            value={next} onChange={(e) => setNext(e.target.value)} />
          <input type="password" required minLength={8} autoComplete="new-password" placeholder="Repeat the new password" aria-label="Repeat the new password"
            value={again} onChange={(e) => setAgain(e.target.value)} />
          <button type="submit" className="cz-pr-btn primary">Change password</button>
          <small>Signed up with Google? Use “Forgot password” on the login page first.</small>
          <Message note={passwordNote} />
        </form>
        <Row label={thisDevice()} hint="Only this browser is shown. CodeZone does not track other devices.">
          <button type="button" className="cz-pr-btn" onClick={onLogout}><LogOut size={15} /> Log out here</button>
        </Row>
        <Row label="Signed in as" hint={user?.role === "ADMIN" ? "Administrator" : "User"}>
          <span className="cz-pr-chip"><Monitor size={14} /> {user?.name}</span>
        </Row>
      </Card>

      {user?.role !== "ADMIN" && (
        <Card icon={Trash2} title="Danger zone" sub="This switches your account off and logs you out" danger>
          <form className="cz-pr-form" onSubmit={deleteAccount}>
            <input type="email" required placeholder="Type your email to confirm" aria-label="Your email" value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} />
            <button type="submit" className="cz-pr-btn danger">Delete my account</button>
            <Message note={deleteNote} />
          </form>
        </Card>
      )}
    </div>
  );
}
