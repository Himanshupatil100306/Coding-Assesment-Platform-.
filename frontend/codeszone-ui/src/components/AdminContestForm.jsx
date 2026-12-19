import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Code2, Search, Zap } from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import { errorMessage, toLocalInput } from "../services/competitionUtils";
import "./AdminContestForm.css";

// Create / edit a contest. Two ways to choose the problems:
//  - 3-problem set: one Low, one Medium and one High problem; the three score weights add up to 100
//  - random pool:   many problems are added, one of them is picked at random when the contest starts

const TIER_DEFS = [
  { key: "LOW", label: "LOW / EASY", short: "Low", difficulty: "EASY", slot: "Problem #1 (Warm-up)", tone: "green" },
  { key: "MEDIUM", label: "MEDIUM", short: "Medium", difficulty: "MEDIUM", slot: "Problem #2 (Core Logic)", tone: "amber" },
  { key: "HIGH", label: "HIGH / HARD", short: "High", difficulty: "HARD", slot: "Problem #3 (Tie-Breaker)", tone: "rose" }
];
const TIER_OF = { EASY: "LOW", MEDIUM: "MEDIUM", HARD: "HIGH" };
const SHORT = { LOW: "Low", MEDIUM: "Medium", HIGH: "High" };
const DEFAULT_WEIGHTS = { LOW: 20, MEDIUM: 35, HIGH: 45 };
const DURATION_CHIPS = [30, 45, 60, 90];
const FILTERS = [
  ["ALL", "All"],
  ["EASY", "Low / Easy"],
  ["MEDIUM", "Medium"],
  ["HARD", "High / Hard"]
];
const MAX_DESCRIPTION = 600;

const emptyTiers = () => ({
  LOW: { problemId: null, weight: DEFAULT_WEIGHTS.LOW },
  MEDIUM: { problemId: null, weight: DEFAULT_WEIGHTS.MEDIUM },
  HIGH: { problemId: null, weight: DEFAULT_WEIGHTS.HIGH }
});

// small line icons (Feather style), so the form does not depend on which icons the icon library offers
const ICONS = {
  shuffle: (
    <>
      <polyline points="16 3 21 3 21 8" />
      <line x1="4" y1="20" x2="21" y2="3" />
      <polyline points="21 16 21 21 16 21" />
      <line x1="15" y1="15" x2="21" y2="21" />
      <line x1="4" y1="4" x2="9" y2="9" />
    </>
  ),
  layers: (
    <>
      <polygon points="12 2 2 7 12 12 22 7 12 2" />
      <polyline points="2 17 12 22 22 17" />
      <polyline points="2 12 12 17 22 12" />
    </>
  ),
  save: (
    <>
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
      <polyline points="17 21 17 13 7 13 7 21" />
      <polyline points="7 3 7 8 15 8" />
    </>
  ),
  database: (
    <>
      <ellipse cx="12" cy="5" rx="9" ry="3" />
      <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
      <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
    </>
  ),
  timer: (
    <>
      <circle cx="12" cy="13" r="8" />
      <polyline points="12 9 12 13 14 15" />
      <line x1="9" y1="2" x2="15" y2="2" />
    </>
  ),
  award: (
    <>
      <circle cx="12" cy="8" r="6" />
      <polyline points="8.2 13.5 7 22 12 19 17 22 15.8 13.5" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </>
  )
};

function Icon({ name, size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

function Section({ number, title, subtitle, aside, children }) {
  return (
    <section className="cf-card">
      <div className="cf-card-head">
        <span className="cf-num">{number}</span>
        <div className="cf-card-title">
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

function windowLabel(startMs, endMs) {
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) return "Set the window";
  const hours = (endMs - startMs) / 3600000;
  if (hours < 1) return `${Math.round(hours * 60)}m Contest Window`;
  if (hours >= 48) return `${Math.round(hours / 24)}d Contest Window`;
  return `${Math.round(hours * 10) / 10}h Contest Window`;
}

export default function AdminContestForm({ editing, onCancel, onSaved }) {
  const { t } = useLanguage();
  const locked = Boolean(editing) && editing.startedAtMs != null; // started: only name, description and pass score can change
  const noticeRef = useRef(null);

  const [name, setName] = useState(editing?.name || "");
  const [description, setDescription] = useState(editing?.description || "");
  const [start, setStart] = useState(() => toLocalInput(editing ? editing.scheduledStartMs : Date.now() + 10 * 60000));
  const [end, setEnd] = useState(() => toLocalInput(editing ? editing.scheduledEndMs : Date.now() + 10 * 60000 + 24 * 3600000));
  const [duration, setDuration] = useState(editing?.durationMinutes ?? 30);
  const [passScore, setPassScore] = useState(editing?.passScore ?? 60);

  const [mode, setMode] = useState(editing ? editing.problemMode || "RANDOM" : "TIERED");
  const [tiers, setTiers] = useState(() => {
    const base = emptyTiers();
    if (editing?.problemMode === "TIERED") {
      for (const row of editing.tiers || []) base[row.tier] = { problemId: row.problemId, weight: row.weight };
    }
    return base;
  });
  const [pool, setPool] = useState(() => new Set(editing && editing.problemMode !== "TIERED" ? editing.problemIds || [] : []));

  const [bank, setBank] = useState([]);
  const [bankState, setBankState] = useState("loading"); // loading | ok | error
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [showIssues, setShowIssues] = useState(false);
  const [tierNote, setTierNote] = useState(null); // message under a tier card when "Random" finds nothing else; it hides itself once that tier's problem changes

  // the problem bank, with the acceptance rate of every problem (falls back to the plain list)
  useEffect(() => {
    let active = true;
    api
      .get("/admin/competitions/problem-bank")
      .catch(() => api.get("/problems"))
      .then((res) => {
        if (!active) return;
        setBank(res.data);
        setBankState("ok");
      })
      .catch(() => {
        if (active) setBankState("error");
      });
    return () => {
      active = false;
    };
  }, []);

  const byId = new Map(bank.map((p) => [p.id, p]));

  // ------------------------------------------------------------------ tiers

  // a problem can only be in one tier: choosing it again moves it
  const setTierProblem = (key, problemId) =>
    setTiers((prev) => {
      const next = { ...prev };
      if (problemId != null) {
        for (const d of TIER_DEFS) {
          if (d.key !== key && next[d.key].problemId === problemId) next[d.key] = { ...next[d.key], problemId: null };
        }
      }
      next[key] = { ...next[key], problemId };
      return next;
    });

  const setWeight = (key, value) => setTiers((prev) => ({ ...prev, [key]: { ...prev[key], weight: value } }));

  // a random problem of the tier's difficulty that is not used yet (any unused problem if there is none)
  const pickRandom = (def, taken) => {
    const free = bank.filter((p) => !taken.has(p.id));
    const same = free.filter((p) => p.difficulty === def.difficulty);
    const list = same.length > 0 ? same : free;
    return list.length > 0 ? list[Math.floor(Math.random() * list.length)].id : null;
  };

  // "Random" always picks a DIFFERENT problem than the one shown now, of this tier's difficulty
  // (any other unused problem, only when the bank has none of that difficulty at all)
  const randomTier = (def) => {
    const taken = new Set(TIER_DEFS.filter((d) => d.key !== def.key).map((d) => tiers[d.key].problemId).filter((v) => v != null));
    const current = tiers[def.key].problemId;
    const free = bank.filter((p) => !taken.has(p.id) && p.id !== current);
    const hasDifficulty = bank.some((p) => p.difficulty === def.difficulty);
    const list = hasDifficulty ? free.filter((p) => p.difficulty === def.difficulty) : free;
    setNotice("");
    if (list.length === 0) {
      setTierNote({
        key: def.key,
        forProblem: current,
        text: hasDifficulty ? `No other ${def.difficulty} problem is available for this tier.` : "No other problem is available for this tier."
      });
      return;
    }
    setTierNote(null);
    setTierProblem(def.key, list[Math.floor(Math.random() * list.length)].id);
  };

  const autoFill = () => {
    const taken = new Set();
    const next = emptyTiers();
    for (const def of TIER_DEFS) {
      const id = pickRandom(def, taken);
      if (id != null) {
        taken.add(id);
        next[def.key].problemId = id;
      }
    }
    setNotice("");
    setTiers(next);
  };

  const resetTiers = () => {
    setNotice("");
    setTiers(emptyTiers());
  };

  const togglePool = (id) =>
    setPool((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // ------------------------------------------------------------------ checks

  const startMs = new Date(start).getTime();
  const endMs = new Date(end).getTime();
  const durationNum = Number(duration);
  const passNum = Number(passScore);
  const weightTotal = TIER_DEFS.reduce((sum, d) => sum + (Number(tiers[d.key].weight) || 0), 0);

  const issues = [];
  if (!name.trim()) issues.push("Enter a contest name.");
  if (!Number.isInteger(passNum) || passNum < 1 || passNum > 100) issues.push("The pass score must be a whole number from 1 to 100.");
  if (!locked) {
    if (!start || Number.isNaN(startMs)) issues.push("Choose a start date and time.");
    else if (startMs < Date.now() - 60000) issues.push("The start time is in the past.");
    if (!Number.isInteger(durationNum) || durationNum < 1 || durationNum > 240) issues.push("The time limit must be a whole number from 1 to 240 minutes.");
    if (!end || Number.isNaN(endMs) || (!Number.isNaN(startMs) && endMs < startMs + (durationNum || 30) * 60000)) {
      issues.push("The contest must end at least one time limit after it starts.");
    }
    if (mode === "TIERED") {
      for (const d of TIER_DEFS) {
        if (tiers[d.key].problemId == null) issues.push(`Choose a ${d.short} problem.`);
      }
      for (const d of TIER_DEFS) {
        const w = Number(tiers[d.key].weight);
        if (!Number.isInteger(w) || w < 1) issues.push(`The ${d.short} score weight must be a whole number of at least 1.`);
      }
      if (weightTotal !== 100) issues.push(`The score weights must add up to 100 (now ${weightTotal}).`);
    } else if (pool.size === 0) {
      issues.push("Add at least one problem to the pool.");
    }
  }

  // ------------------------------------------------------------------ saving

  const save = async (e) => {
    if (e) e.preventDefault();
    setNotice("");
    if (issues.length > 0) {
      setShowIssues(true);
      requestAnimationFrame(() => noticeRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
      return;
    }
    setShowIssues(false);

    const payload = locked
      ? { name: name.trim(), description, passScore: passNum }
      : {
          name: name.trim(),
          description,
          startTimeMs: startMs,
          endTimeMs: endMs,
          durationMinutes: durationNum,
          passScore: passNum,
          problemMode: mode,
          ...(mode === "TIERED"
            ? { tiers: TIER_DEFS.map((d) => ({ tier: d.key, problemId: tiers[d.key].problemId, weight: Number(tiers[d.key].weight) })) }
            : { problemIds: [...pool] })
        };

    setSaving(true);
    try {
      if (editing) await api.put(`/admin/competitions/${editing.id}`, payload);
      else await api.post("/admin/competitions", payload);
      onSaved(editing ? "updated" : "created");
    } catch (err) {
      setNotice(errorMessage(err, t));
      requestAnimationFrame(() => noticeRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    } finally {
      setSaving(false);
    }
  };

  // ------------------------------------------------------------------ bank list

  const query = search.trim().toLowerCase();
  const shown = bank.filter(
    (p) =>
      (filter === "ALL" || p.difficulty === filter) &&
      (!query || p.title.toLowerCase().includes(query) || (p.topicTags || []).join(" ").toLowerCase().includes(query))
  );

  const bankMeta = (p) =>
    `${(p.topicTags || []).slice(0, 3).join(" & ") || "No topic"} \u2022 ${p.acceptance != null ? `Acceptance ${p.acceptance}%` : "No submissions yet"}`;

  const renderBankAction = (p) => {
    if (mode === "TIERED") {
      const assigned = TIER_DEFS.find((d) => tiers[d.key].problemId === p.id);
      if (assigned) {
        return (
          <button type="button" className="cf-assign on" disabled={locked} onClick={() => setTierProblem(assigned.key, null)} title="Click to remove">
            <Check size={13} /> Assigned to {assigned.short}
          </button>
        );
      }
      const tier = TIER_OF[p.difficulty] || "LOW";
      return (
        <button type="button" className="cf-assign" disabled={locked} onClick={() => setTierProblem(tier, p.id)}>
          + Set as {SHORT[tier]}
        </button>
      );
    }
    const inPool = pool.has(p.id);
    return inPool ? (
      <button type="button" className="cf-assign on" disabled={locked} onClick={() => togglePool(p.id)} title="Click to remove">
        <Check size={13} /> In pool
      </button>
    ) : (
      <button type="button" className="cf-assign" disabled={locked} onClick={() => togglePool(p.id)}>
        + Add to pool
      </button>
    );
  };

  const optionList = (def) => {
    const matching = bank.filter((p) => p.difficulty === def.difficulty);
    const others = bank.filter((p) => p.difficulty !== def.difficulty);
    return (
      <>
        <option value="">Select a problem...</option>
        {matching.length > 0 && (
          <optgroup label={`${def.short} (${def.difficulty})`}>
            {matching.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </optgroup>
        )}
        {others.length > 0 && (
          <optgroup label="Other difficulties">
            {others.map((p) => (
              <option key={p.id} value={p.id}>{p.title} ({p.difficulty})</option>
            ))}
          </optgroup>
        )}
      </>
    );
  };

  const ready = issues.length === 0;

  return (
    <form className="cf" onSubmit={save} noValidate>
      {/* ---------- top bar ---------- */}
      <header className="cf-top">
        <div className="cf-top-left">
          <button type="button" className="cf-back" onClick={onCancel}>
            <ArrowLeft size={15} /> Contests
          </button>
          <span className="cf-slash">/</span>
          <span className="cf-logo"><Code2 size={18} /></span>
          <div>
            <div className="cf-title">{editing ? "Edit Coding Contest" : "Create Coding Contest"}</div>
            <div className="cf-sub">Configure schedule, exam rules &amp; tiered problem sets</div>
          </div>
        </div>
        <div className="cf-top-right">
          <span className={`cf-chip ${ready ? "ok" : "warn"}`}>
            <i /> {ready ? "Ready to Publish" : `${issues.length} to fix`}
          </span>
          <button type="button" className="cf-btn" onClick={onCancel}>Cancel</button>
          <button type="submit" className="cf-btn primary" disabled={saving}>
            <Check size={15} /> {saving ? "Saving..." : "Save Contest"}
          </button>
        </div>
      </header>

      {(notice || (showIssues && issues.length > 0)) && (
        <div className="cf-notice" ref={noticeRef} role="alert">
          {notice && <div>❌ {notice}</div>}
          {showIssues && issues.length > 0 && (
            <>
              <b>Fix these before saving:</b>
              <ul>
                {issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      {locked && <div className="cf-info">This contest has already started, so only its name, description and pass score can be changed.</div>}

      {/* ---------- 1. details ---------- */}
      <Section number="1" title="Contest Details" subtitle="Title and instructions displayed on the participant exam lobby." aside={<span className="cf-aside">Required</span>}>
        <label className="cf-label" htmlFor="cf-name">
          Contest name <span className="cf-star">*</span>
        </label>
        <input
          id="cf-name"
          className="cf-field"
          value={name}
          maxLength={120}
          placeholder="e.g., Weekly Algorithm & Data Structures Sprint #42"
          onChange={(e) => setName(e.target.value)}
        />

        <div className="cf-label-row">
          <label className="cf-label" htmlFor="cf-desc">Description</label>
          <span className="cf-aside">{description.length} / {MAX_DESCRIPTION} chars</span>
        </div>
        <textarea
          id="cf-desc"
          className="cf-field"
          rows={4}
          value={description}
          maxLength={MAX_DESCRIPTION}
          placeholder="Outline allowed programming languages, evaluation criteria, edge-case rules, and certificate eligibility..."
          onChange={(e) => setDescription(e.target.value)}
        />
      </Section>

      {/* ---------- 2. schedule ---------- */}
      <Section
        number="2"
        title="Schedule & Exam Constraints"
        subtitle="Define availability window, per-participant timer, and certificate threshold."
        aside={<span className="cf-pill-info"><Icon name="calendar" size={13} /> {windowLabel(startMs, endMs)}</span>}
      >
        <div className="cf-grid2">
          <div>
            <label className="cf-label" htmlFor="cf-start">Start date and time</label>
            <input id="cf-start" type="datetime-local" className="cf-field" value={start} disabled={locked} onChange={(e) => setStart(e.target.value)} />
            <span className="cf-hint">Participants can begin the exam starting at this time.</span>
          </div>
          <div>
            <label className="cf-label" htmlFor="cf-end">Contest end date and time</label>
            <input id="cf-end" type="datetime-local" className="cf-field" value={end} min={start} disabled={locked} onChange={(e) => setEnd(e.target.value)} />
            <span className="cf-hint">The contest closes for everyone at this time.</span>
          </div>
        </div>

        <div className="cf-grid2 cf-panels">
          <div className="cf-panel">
            <div className="cf-panel-title"><Icon name="timer" size={15} /> Time limit per participant (minutes)</div>
            <div className="cf-inline">
              <input
                type="number"
                min={1}
                max={240}
                className="cf-field cf-short"
                value={duration}
                disabled={locked}
                onChange={(e) => setDuration(e.target.value)}
                aria-label="Time limit in minutes"
              />
              <div className="cf-chips">
                {DURATION_CHIPS.map((m) => (
                  <button key={m} type="button" className={`cf-mini ${durationNum === m ? "on" : ""}`} disabled={locked} onClick={() => setDuration(m)}>
                    {m}m
                  </button>
                ))}
              </div>
            </div>
            <span className="cf-hint">
              Each participant&apos;s time to write and submit code, counted from when they press <b>Start exam</b>.
            </span>
          </div>

          <div className="cf-panel">
            <div className="cf-panel-title">
              <Icon name="award" size={15} /> Pass score
              <span className="cf-chip ok small">{passNum > 0 ? passNum : "?"}% Required</span>
            </div>
            <div className="cf-inline">
              <input
                type="number"
                min={1}
                max={100}
                className="cf-field cf-short"
                value={passScore}
                onChange={(e) => setPassScore(e.target.value)}
                aria-label="Pass score"
              />
              <input
                type="range"
                min={1}
                max={100}
                className="cf-range"
                value={passNum >= 1 && passNum <= 100 ? passNum : 1}
                onChange={(e) => setPassScore(e.target.value)}
                aria-label="Pass score slider"
              />
            </div>
            <span className="cf-hint">Score from 1 to 100 needed for a certificate.</span>
          </div>
        </div>
      </Section>

      {/* ---------- 3. problems ---------- */}
      <Section
        number="3"
        title="Contest Problems Configuration"
        subtitle={mode === "TIERED" ? "Assign 3 graded problems across Low, Medium, and High difficulty tiers." : "Add problems to a pool; one is picked at random when the contest starts."}
        aside={
          <div className="cf-toggle" role="group" aria-label="Problem selection mode">
            <button type="button" className={mode === "TIERED" ? "on" : ""} disabled={locked} onClick={() => setMode("TIERED")}>
              <Icon name="layers" size={14} /> 3-Problem Set (Low / Med / High)
            </button>
            <button type="button" className={mode === "RANDOM" ? "on" : ""} disabled={locked} onClick={() => setMode("RANDOM")}>
              <Icon name="shuffle" size={14} /> Random Pool (1 Picked)
            </button>
          </div>
        }
      >
        {mode === "TIERED" ? (
          <>
            <div className="cf-bar">
              <span className="cf-bar-icon"><Icon name="layers" size={18} /></span>
              <div className="cf-bar-text">
                <b>Balanced 3-Tier Exam Structure</b>
                <span>
                  Total Score Weight: <b className={weightTotal === 100 ? "good" : "bad"}>{weightTotal} pts</b>
                  {weightTotal !== 100 && " (must be 100)"}
                </span>
              </div>
              <div className="cf-bar-actions">
                <button type="button" className="cf-btn primary small" disabled={locked || bank.length === 0} onClick={autoFill}>
                  <Zap size={14} /> Auto-Fill Balanced Set
                </button>
                <button type="button" className="cf-btn small" disabled={locked} onClick={resetTiers}>Reset</button>
              </div>
            </div>

            <div className="cf-tiers">
              {TIER_DEFS.map((d) => {
                const slot = tiers[d.key];
                const problem = byId.get(slot.problemId);
                return (
                  <div key={d.key} className={`cf-tier ${d.tone}`}>
                    <div className="cf-tier-top">
                      <span className="cf-tier-tag"><i /> {d.label}</span>
                      <button type="button" className="cf-rand" disabled={locked || bank.length === 0} onClick={() => randomTier(d)}>
                        <Icon name="shuffle" size={13} /> Random
                      </button>
                    </div>
                    <div className="cf-slot">{d.slot}</div>
                    <select
                      className="cf-field"
                      value={slot.problemId ?? ""}
                      disabled={locked}
                      onChange={(e) => setTierProblem(d.key, e.target.value ? Number(e.target.value) : null)}
                      aria-label={`${d.short} problem`}
                    >
                      {optionList(d)}
                    </select>
                    <div className="cf-tier-meta">
                      {problem ? (
                        <>
                          <span>{(problem.topicTags || []).slice(0, 3).join(" & ") || "No topic"}</span>
                          <span>{problem.acceptance != null ? `Acc: ${problem.acceptance}%` : "Acc: -"}</span>
                        </>
                      ) : (
                        <span>No problem selected yet</span>
                      )}
                    </div>
                    {tierNote && tierNote.key === d.key && tierNote.forProblem === slot.problemId && (
                      <span className="cf-hint" role="status" style={{ color: "#dc2626", marginTop: 0, marginBottom: "10px" }}>{tierNote.text}</span>
                    )}
                    <div className="cf-weight">
                      <span>Score Weight:</span>
                      <div className="cf-pts">
                        <input
                          type="number"
                          min={1}
                          max={98}
                          value={slot.weight}
                          disabled={locked}
                          onChange={(e) => setWeight(d.key, e.target.value)}
                          aria-label={`${d.short} score weight`}
                        />
                        <em>pts</em>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="cf-bar">
            <span className="cf-bar-icon"><Icon name="shuffle" size={18} /></span>
            <div className="cf-bar-text">
              <b>Random Pool</b>
              <span>
                <b className={pool.size > 0 ? "good" : "bad"}>{pool.size}</b> problem{pool.size === 1 ? "" : "s"} in the pool. One is picked at random when the contest starts, and everyone gets the same problem.
              </span>
            </div>
            <div className="cf-bar-actions">
              <button type="button" className="cf-btn small" disabled={locked} onClick={() => setPool(new Set(shown.map((p) => p.id)))}>Add all shown</button>
              <button type="button" className="cf-btn small" disabled={locked} onClick={() => setPool(new Set())}>Clear</button>
            </div>
          </div>
        )}

        {/* ---------- problem bank ---------- */}
        <div className="cf-bank-head">
          <span><Icon name="database" size={15} /> Browse Problem Bank &amp; Quick-Assign</span>
          <div className="cf-filters">
            {FILTERS.map(([key, label]) => (
              <button key={key} type="button" className={filter === key ? "on" : ""} onClick={() => setFilter(key)}>{label}</button>
            ))}
          </div>
        </div>

        <label className="cf-search">
          <Search size={16} />
          <input value={search} placeholder="Search problem bank by title or topic (e.g., Arrays, Dynamic Programming, Trees)..." onChange={(e) => setSearch(e.target.value)} />
        </label>

        <div className="cf-bank">
          {bankState === "loading" && <div className="cf-empty">Loading problems...</div>}
          {bankState === "error" && <div className="cf-empty">Could not load the problems. Check that the backend is running, then reopen this form.</div>}
          {bankState === "ok" && shown.length === 0 && <div className="cf-empty">{bank.length === 0 ? "No problems yet. Add problems first." : "No problem matches your search."}</div>}
          {shown.map((p) => (
            <div key={p.id} className="cf-bank-row">
              <div>
                <div className="cf-bank-title">
                  {p.title} <span className={`cf-badge ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span>
                </div>
                <div className="cf-bank-meta">{bankMeta(p)}</div>
              </div>
              {renderBankAction(p)}
            </div>
          ))}
        </div>
      </Section>

      {/* ---------- bottom actions ---------- */}
      <div className="cf-bottom">
        <div className="cf-bottom-actions">
          <button type="submit" className="cf-btn primary big" disabled={saving}>
            <Icon name="save" size={16} /> {saving ? "Saving..." : "Save Contest"}
          </button>
          <button type="button" className="cf-btn big" onClick={onCancel}>Cancel</button>
        </div>
        <span className="cf-hint">All changes are validated before publishing.</span>
      </div>
    </form>
  );
}
