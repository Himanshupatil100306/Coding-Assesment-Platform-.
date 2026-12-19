import React, { useEffect, useState } from "react";
import {
  AtSign, BriefcaseBusiness, Cake, ChevronRight, FileText, GitBranch, GraduationCap, IdCard,
  Link2, Mail, MapPin, Phone, User, Users, Wrench
} from "lucide-react";
import api from "../services/api";
import ProfileOverview from "./ProfileOverview";
import "./SettingsTab.css";

// This is the "Profile Settings" page: who you are. Preferences and security are in AppSettings ("Settings").

const GENERAL = [
  { key: "name", label: "Display Name", icon: User },
  { key: "gender", label: "Gender", icon: Users, options: ["Female", "Male", "Non-binary", "Prefer not to say"] },
  { key: "location", label: "Location", icon: MapPin },
  { key: "birthday", label: "Birthday", icon: Cake, type: "date" },
  { key: "website", label: "Website", icon: Link2 },
  { key: "github", label: "GitHub", icon: GitBranch },
  { key: "linkedin", label: "LinkedIn", icon: BriefcaseBusiness },
  { key: "x", label: "X", icon: AtSign },
  { key: "readme", label: "ReadMe", icon: FileText, long: true },
];
const EXPERIENCE = [
  { key: "work", label: "Work", icon: BriefcaseBusiness, long: true },
  { key: "education", label: "Education", icon: GraduationCap, long: true },
  { key: "skills", label: "Skills", icon: Wrench, long: true },
];

const maskEmail = (email) => {
  const [name, domain] = String(email || "").split("@");
  return domain ? `${name.slice(0, Math.max(2, name.length - 4))}****@${domain}` : "";
};

function Section({ title, sub, children }) {
  return (
    <section>
      <h3>{title}</h3>
      {sub && <p>{sub}</p>}
      <div className="cz-glass-panel cz-st-card">{children}</div>
    </section>
  );
}

export default function SettingsTab({ user, onNameChange, dashData, problems }) {
  const [view, setView] = useState("profile"); // profile | edit
  const [account, setAccount] = useState({ id: user?.id, email: user?.email, profile: {} });
  const [open, setOpen] = useState(null);
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    api.get("/account")
      .then((res) => { setAccount(res.data); setLoaded(true); })
      .catch(() => setMessage({ ok: false, text: "Could not load your profile. Is the backend restarted?" }));
  }, []);

  const toggle = (key, value = "") => {
    setOpen(open === key ? null : key);
    setDraft(value);
    setMessage(null);
  };

  const save = async (e, key) => {
    e.preventDefault();
    setMessage(null);
    try {
      if (key === "name") {
        if (!draft.trim()) return;
        const res = await api.put("/dashboard/profile", { name: draft });
        onNameChange(res.data.name);
      } else {
        const res = await api.put("/account/profile", { [key]: draft });
        setAccount((a) => ({ ...a, profile: res.data }));
      }
      setOpen(null);
      setMessage({ ok: true, text: "Saved" });
    } catch (err) {
      setMessage({ ok: false, text: err.response?.data?.message || "Could not save. Please try again." });
    }
  };

  const row = ({ key, label, icon: Icon, options, type, long }, value, shown = value) => (
    <div className="cz-st-item" key={key}>
      <button type="button" className="cz-st-row" onClick={() => toggle(key, value)} aria-expanded={open === key}>
        <Icon size={18} aria-hidden="true" />
        <strong>{label}</strong>
        <span>{shown}</span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>
      {open === key && (
        <form className="cz-st-form" onSubmit={(e) => save(e, key)}>
          {options ? (
            <select value={draft} onChange={(e) => setDraft(e.target.value)} aria-label={label}>
              <option value="">Not set</option>
              {options.map((o) => <option key={o}>{o}</option>)}
            </select>
          ) : long ? (
            <textarea rows={4} maxLength={2000} value={draft} onChange={(e) => setDraft(e.target.value)} aria-label={label} />
          ) : (
            <input type={type || "text"} maxLength={200} value={draft} onChange={(e) => setDraft(e.target.value)} aria-label={label} />
          )}
          <button type="submit" disabled={!loaded && key !== "name"}>Save</button>
        </form>
      )}
    </div>
  );

  const profile = account.profile || {};
  const initials = (user?.name || "CZ").split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);

  const switcher = (
    <div className="cz-pf-switch" role="group" aria-label="Profile view">
      <button type="button" className={view === "profile" ? "active" : ""} aria-pressed={view === "profile"} onClick={() => setView("profile")}>Profile</button>
      <button type="button" className={view === "edit" ? "active" : ""} aria-pressed={view === "edit"} onClick={() => setView("edit")}>Edit details</button>
    </div>
  );

  if (view === "profile") {
    return (
      <div className="cz-pf-wrap">
        {switcher}
        <ProfileOverview user={user} account={account} dashData={dashData} problems={problems} onEdit={() => setView("edit")} />
      </div>
    );
  }

  return (
    <div className="cz-st">
      {switcher}
      <div className="cz-st-avatar" aria-hidden="true">{initials}</div>
      {message && <div className={`cz-st-msg ${message.ok ? "ok" : "bad"}`} role="status">{message.text}</div>}

      <Section title="General" sub="Manage your basic profile information.">
        {GENERAL.map((f) => row(f, f.key === "name" ? user?.name || "" : profile[f.key] || ""))}
      </Section>

      <Section title="Experience" sub="Share your growth from learning to career.">
        {EXPERIENCE.map((f) => row(f, profile[f.key] || ""))}
      </Section>

      <Section title="Contact" sub="Your password and account security are in Settings.">
        <div className="cz-st-row static"><IdCard size={18} /><strong>CodeZone ID</strong><span>{account.id}</span></div>
        <div className="cz-st-row static"><Mail size={18} /><strong>Email</strong><span>{maskEmail(account.email)}</span></div>
        {row({ key: "phone", label: "Phone Number", icon: Phone, type: "tel" }, profile.phone || "")}
      </Section>
    </div>
  );
}
