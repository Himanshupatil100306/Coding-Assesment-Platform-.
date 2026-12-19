import React, { useEffect, useRef, useState } from "react";
import { CheckSquare, Copy, Download, Eye, Gauge, Pencil, Plus, Trash2, Zap } from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import { Section, StatCard } from "./assessments/AssessmentUI";
import "./assessments/Assessments.css";
import "./assessments/Organizer.css";
import "./assessments/AssessmentPolish.css";
import "./assessments/AssessmentOverview.css";
import "./assessments/AssessmentButtons.css";

const LEVELS = ["EASY", "MEDIUM", "HARD"];
const BADGE = { EASY: "live", MEDIUM: "scheduled", HARD: "cancelled" };
const STARTERS = [["Java", "javaStarterCode"], ["Python", "pythonStarterCode"], ["C++", "cppStarterCode"], ["JavaScript", "javascriptStarterCode"]];
const row = { display: "flex", gap: 8, flexWrap: "wrap" };

const samples = (p) => (p.testCases || []).filter((c) => c.visible).length;
const hidden = (p) => (p.testCases || []).filter((c) => !c.visible).length;
const missingCode = (p) => STARTERS.filter(([, field]) => !p[field]).map(([name]) => name);

const issues = (p) => {
  const found = [];
  if (!hidden(p)) found.push("No hidden test cases");
  if (!samples(p)) found.push("No sample test case");
  if (missingCode(p).length) found.push(`No starter code: ${missingCode(p).join(", ")}`);
  return found;
};

// Quotes each value, and stops spreadsheet apps from treating a value as a formula
const cell = (value) => {
  const text = String(value ?? "");
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

function exportCsv(rows, rates) {
  const header = ["Title", "Difficulty", "Tags", "Sample cases", "Hidden cases", "Acceptance %"];
  const lines = rows.map((p) => [p.title, p.difficulty, (p.topicTags || []).join(" "), samples(p), hidden(p),
    rates[p.id] == null ? "" : Math.round(rates[p.id])]);
  const csv = [header, ...lines].map((line) => line.map(cell).join(",")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" }));
  link.download = "codezone-problems.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function Preview({ problem, onClose, onEdit }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog ref={ref} className="cz-as-dialog" style={{ width: "min(680px, calc(100% - 32px))" }} aria-label={problem.title} onClose={onClose}>
      <div className="cz-as-head">
        <h2>{problem.title}</h2>
        <span className={`cz-as-badge ${BADGE[problem.difficulty]}`}>{problem.difficulty}</span>
      </div>
      <p className="cz-as-muted">{(problem.topicTags || []).join(" · ")}</p>
      <p style={{ whiteSpace: "pre-wrap" }}>{problem.description}</p>
      <h3>Test cases</h3>
      <ul className="cz-as-activity">
        {(problem.testCases || []).map((c, i) => (
          <li key={c.id}>
            <span>Case {i + 1} ({c.visible ? "sample" : "hidden"})</span>
            <pre style={{ margin: "4px 0", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{`Input:\n${c.input}\nExpected:\n${c.expectedOutput}`}</pre>
          </li>
        ))}
      </ul>
      <div style={row}>
        <button type="button" className="cz-as-btn primary" onClick={() => { ref.current.close(); onEdit(problem.id); }}>Edit</button>
        <button type="button" className="cz-as-btn" onClick={() => ref.current.close()}>Close</button>
      </div>
    </dialog>
  );
}

export default function AdminProblems({ problems, onAdd, onEdit, onChanged }) {
  const { te } = useLanguage();
  const [rates, setRates] = useState({});
  const [search, setSearch] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [tag, setTag] = useState("");
  const [sort, setSort] = useState("number");
  const [picked, setPicked] = useState([]);
  const [preview, setPreview] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get("/problems/stats").then((res) => setRates(res.data)).catch(() => {});
  }, []);

  const tags = [...new Set(problems.flatMap((p) => p.topicTags || []))].sort();
  const query = search.trim().toLowerCase();
  const sorts = {
    number: ["Oldest first", (a, b) => a.id - b.id],
    newest: ["Newest first", (a, b) => b.id - a.id],
    title: ["Title A-Z", (a, b) => a.title.localeCompare(b.title)],
    difficulty: ["Easy to hard", (a, b) => LEVELS.indexOf(a.difficulty) - LEVELS.indexOf(b.difficulty)],
    hardest: ["Lowest acceptance", (a, b) => (rates[a.id] ?? 101) - (rates[b.id] ?? 101)]
  };
  const shown = problems
    .filter((p) => (!difficulty || p.difficulty === difficulty)
      && (!tag || p.topicTags?.includes(tag))
      && `${p.title} ${(p.topicTags || []).join(" ")}`.toLowerCase().includes(query))
    .sort(sorts[sort][1]);

  // only rows that are on screen can be bulk deleted
  const selected = shown.filter((p) => picked.includes(p.id));
  const allPicked = shown.length > 0 && selected.length === shown.length;
  const toggle = (id) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);

  const remove = async (list) => {
    const what = list.length === 1 ? `"${list[0].title}"` : `${list.length} problems`;
    if (!window.confirm(`Delete ${what}? This cannot be undone.`)) return;
    setBusy(true);
    setError("");
    setMessage("");
    const failures = [];
    for (const p of list) {
      try {
        await api.delete(`/admin/problems/${p.id}`);
      } catch (err) {
        failures.push(`${p.title}: ${err.response?.data?.message || "could not be deleted"}`);
      }
    }
    setPicked([]);
    setMessage(`${list.length - failures.length} deleted`);
    setError(failures.join(" | "));
    setBusy(false);
    onChanged();
  };

  const duplicate = async (p) => {
    const taken = new Set(problems.map((x) => x.title.toLowerCase()));
    let title = `${p.title} (copy)`;
    for (let n = 2; taken.has(title.toLowerCase()); n++) title = `${p.title} (copy ${n})`;
    if (!window.confirm(`Create "${title}"? Users will see it right away.`)) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api.post("/admin/problems", {
        title,
        description: p.description,
        difficulty: p.difficulty,
        topicTags: p.topicTags,
        ...Object.fromEntries(STARTERS.map(([, field]) => [field, p[field]])),
        testCases: (p.testCases || []).map(({ input, expectedOutput, visible }) => ({ input, expectedOutput, visible }))
      });
      setMessage(`Created "${title}"`);
      onChanged();
    } catch (err) {
      setError(err.response?.data?.message || "Could not copy the problem.");
    } finally {
      setBusy(false);
    }
  };

  const attention = problems.filter((p) => issues(p).length);
  const topics = tags
    .map((name) => [name, problems.filter((p) => p.topicTags?.includes(name)).length])
    .sort((a, b) => b[1] - a[1]);

  return (
    <div className="cz-as-stack cz-as-page">
      <div className="cz-stats-grid">
        <StatCard tone="purple" icon={<CheckSquare size={22} />} label="Total problems" value={problems.length} hint={`${tags.length} topics`} />
        {[["EASY", "teal", Zap], ["MEDIUM", "amber", Gauge], ["HARD", "blue", Gauge]].map(([level, tone, Icon]) => (
          <StatCard key={level} tone={tone} icon={<Icon size={22} />} label={te("difficulty", level)}
            value={problems.filter((p) => p.difficulty === level).length} hint="Problems" />
        ))}
      </div>

      {message && <p className="cz-as-muted" role="status">{message}</p>}
      {error && <p className="cz-org-error" role="alert">{error}</p>}

      <Section title={`Manage problems (${shown.length})`} action={
        <div style={row}>
          <button type="button" className="cz-as-btn" disabled={!shown.length} onClick={() => exportCsv(shown, rates)}><Download size={14} /> Export CSV</button>
          <button type="button" className="cz-as-btn primary" onClick={onAdd}><Plus size={14} /> Add problem</button>
        </div>
      }>
        <div className="cz-as-filters" style={{ margin: "12px 0" }}>
          <input className="cz-org-input" style={{ flex: "1 1 240px", width: "auto" }} value={search}
            onChange={(e) => setSearch(e.target.value)} placeholder="Search title or tag" aria-label="Search problems" />
          <select className="cz-org-input" style={{ width: "auto" }} value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="Difficulty">
            <option value="">All difficulties</option>
            {LEVELS.map((l) => <option key={l} value={l}>{te("difficulty", l)}</option>)}
          </select>
          <select className="cz-org-input" style={{ width: "auto" }} value={tag} onChange={(e) => setTag(e.target.value)} aria-label="Topic">
            <option value="">All topics</option>
            {tags.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <select className="cz-org-input" style={{ width: "auto" }} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
            {Object.entries(sorts).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
          </select>
          {selected.length > 0 && (
            <button type="button" className="cz-as-btn" disabled={busy} onClick={() => remove(selected)}>
              <Trash2 size={14} /> Delete selected ({selected.length})
            </button>
          )}
        </div>

        {!shown.length ? <p className="cz-as-muted">No problems match.</p> : (
          <div className="cz-as-scroll">
            <table className="cz-as-table">
              <thead>
                <tr>
                  <th scope="col">
                    <input type="checkbox" aria-label="Select all shown" checked={allPicked}
                      onChange={() => setPicked(allPicked ? [] : shown.map((p) => p.id))} />
                  </th>
                  {["#", "Title", "Difficulty", "Test cases", "Acceptance", "Actions"].map((h) => <th key={h} scope="col">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {shown.map((p, i) => (
                  <tr key={p.id}>
                    <td><input type="checkbox" aria-label={`Select ${p.title}`} checked={picked.includes(p.id)} onChange={() => toggle(p.id)} /></td>
                    <td>{i + 1}</td>
                    <td><strong>{p.title}</strong><div className="cz-as-muted">{(p.topicTags || []).join(", ")}</div></td>
                    <td><span className={`cz-as-badge ${BADGE[p.difficulty]}`}>{te("difficulty", p.difficulty)}</span></td>
                    <td>{samples(p)} sample · {hidden(p)} hidden</td>
                    <td>
                      {rates[p.id] == null ? <span className="cz-as-muted">No attempts</span> : (
                        <span className="cz-as-score">
                          <span className="cz-as-score-bar" aria-hidden="true"><span style={{ width: `${rates[p.id]}%` }} /></span>
                          {Math.round(rates[p.id])}%
                        </span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button type="button" className="cz-as-btn" title="Preview" aria-label={`Preview ${p.title}`} onClick={() => setPreview(p)}><Eye size={14} /></button>
                        <button type="button" className="cz-as-btn primary" onClick={() => onEdit(p.id)}><Pencil size={14} /> Edit</button>
                        <button type="button" className="cz-as-btn" title="Duplicate" aria-label={`Duplicate ${p.title}`} disabled={busy} onClick={() => duplicate(p)}><Copy size={14} /></button>
                        <button type="button" className="cz-as-btn" title="Delete" aria-label={`Delete ${p.title}`} disabled={busy} onClick={() => remove([p])}><Trash2 size={14} color="#ef4444" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <div className="cz-as-columns">
        <Section title={`Needs attention (${attention.length})`}>
          {!attention.length ? <p className="cz-as-muted">Every problem has test cases and starter code.</p> : (
            <ul className="cz-as-activity">
              {attention.slice(0, 8).map((p) => (
                <li key={p.id}>
                  <button type="button" className="cz-as-btn" style={{ alignSelf: "flex-start" }} onClick={() => onEdit(p.id)}>{p.title}</button>
                  <span className="cz-as-muted">{issues(p).join(" · ")}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Topic coverage">
          <div className="cz-as-filters">
            {topics.map(([name, n]) => (
              <button key={name} type="button" className={`cz-as-btn ${tag === name ? "primary" : ""}`} aria-pressed={tag === name}
                onClick={() => setTag(tag === name ? "" : name)}>
                {name} ({n})
              </button>
            ))}
          </div>
        </Section>
      </div>

      {preview && <Preview key={preview.id} problem={preview} onClose={() => setPreview(null)} onEdit={onEdit} />}
    </div>
  );
}
