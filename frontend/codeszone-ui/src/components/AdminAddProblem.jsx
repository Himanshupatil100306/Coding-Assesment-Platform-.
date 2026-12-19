import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Circle, Eye, EyeOff, Plus, Trash2, X } from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import { DEFAULT_CODE } from "../services/starterCode";
import "./AdminAddProblem.css";

const LANGUAGES = [
  { key: "java", label: "Java", field: "javaStarterCode" },
  { key: "python", label: "Python", field: "pythonStarterCode" },
  { key: "cpp", label: "C++", field: "cppStarterCode" },
  { key: "javascript", label: "JavaScript", field: "javascriptStarterCode" },
];
const DIFFICULTIES = ["EASY", "MEDIUM", "HARD"];

// "two pointers" -> "TWO_POINTERS", the format the existing problems use
const toTag = (text) => text.trim().toUpperCase().replace(/\s+/g, "_");

function Card({ step, title, sub, children }) {
  return (
    <section className="cz-glass-panel cz-ap-card">
      <header>
        <b>{step}</b>
        <div><h3>{title}</h3><p>{sub}</p></div>
      </header>
      {children}
    </section>
  );
}

// The unsaved form is kept for this browser tab only, because it can contain hidden test cases.
const DRAFT_KEY = "cz-new-problem-draft";

function readDraft() {
  try {
    return JSON.parse(sessionStorage.getItem(DRAFT_KEY)) || {};
  } catch {
    return {};
  }
}

// memo: typing in one field no longer redraws every test case
const TestCaseRow = memo(function TestCaseRow({ testCase: c, number, canRemove, inputLabel, outputLabel, onChange, onRemove }) {
  return (
    <div className="cz-ap-case">
      <div className="cz-ap-case-head">
        <strong>Case {number}</strong>
        <button type="button" onClick={() => onChange(c.id, { visible: !c.visible })}>
          {c.visible ? <><Eye size={14} /> Sample</> : <><EyeOff size={14} /> Hidden</>}
        </button>
        {canRemove && (
          <button type="button" className="remove" aria-label={`Remove case ${number}`} onClick={() => onRemove(c.id)}>
            <Trash2 size={14} />
          </button>
        )}
      </div>
      <div className="cz-ap-io">
        <label>{inputLabel}
          <textarea rows={3} value={c.input} onChange={(e) => onChange(c.id, { input: e.target.value })} required />
        </label>
        <label>{outputLabel}
          <textarea rows={3} value={c.expectedOutput} onChange={(e) => onChange(c.id, { expectedOutput: e.target.value })} required />
        </label>
      </div>
    </div>
  );
});

// An existing problem in the shape the form uses
const fromProblem = (p) => ({
  title: p.title,
  description: p.description,
  difficulty: p.difficulty,
  tags: p.topicTags || [],
  code: Object.fromEntries(LANGUAGES.map((l) => [l.key, p[l.field] || ""])),
  cases: p.testCases?.length
    ? p.testCases.map((c, i) => ({ id: i + 1, input: c.input, expectedOutput: c.expectedOutput, visible: c.visible }))
    : undefined,
});

// Without `editing` it adds a new problem; with it, it changes that problem.
export default function AdminAddProblem({ problems = [], onSaved, editing = null }) {
  const { t, te } = useLanguage();
  const [draft] = useState(() => (editing ? fromProblem(editing) : readDraft()));
  const nextId = useRef(Math.max(1, ...(draft.cases || []).map((c) => c.id)) + 1);
  const [title, setTitle] = useState(draft.title || "");
  const [description, setDescription] = useState(draft.description || "");
  const [difficulty, setDifficulty] = useState(draft.difficulty || "EASY");
  const [tags, setTags] = useState(draft.tags || []);
  const [tagText, setTagText] = useState("");
  const [language, setLanguage] = useState("java");
  const [code, setCode] = useState(draft.code || { ...DEFAULT_CODE });
  const [cases, setCases] = useState(draft.cases || [{ id: 1, input: "", expectedOutput: "", visible: true }]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  // Save the draft shortly after typing stops, not on every key press
  useEffect(() => {
    if (editing) return undefined; // editing never touches the new-problem draft
    const timer = setTimeout(() => {
      try {
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ title, description, difficulty, tags, code, cases }));
      } catch {
        // storage full or blocked: the form still works
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [editing, title, description, difficulty, tags, code, cases]);

  const titles = useMemo(
    () => new Set(problems.filter((p) => p.id !== editing?.id).map((p) => p.title.trim().toLowerCase())),
    [problems, editing]
  );
  const duplicate = titles.has(title.trim().toLowerCase());
  const checks = [
    { label: "Unique title", done: Boolean(title.trim()) && !duplicate },
    { label: "Description", done: Boolean(description.trim()) },
    { label: "At least one topic tag", done: tags.length > 0 || Boolean(tagText.trim()) },
    { label: "All test cases filled in", done: cases.every((c) => c.input.trim() && c.expectedOutput.trim()) },
    { label: "At least one sample test case", done: cases.some((c) => c.visible) },
  ];
  const ready = checks.every((c) => c.done);

  const withTyped = (list) => [...new Set([...list, ...tagText.split(",").map(toTag).filter(Boolean)])];
  const addTags = () => { setTags(withTyped(tags)); setTagText(""); };
  const changeCase = useCallback((id, patch) => {
    setCases((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);
  const removeCase = useCallback((id) => setCases((list) => list.filter((c) => c.id !== id)), []);
  const addCase = () => setCases([...cases, { id: nextId.current++, input: "", expectedOutput: "", visible: false }]);

  // Ctrl + S or Ctrl + Enter saves from any field
  const onShortcut = (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === "Enter" || e.key.toLowerCase() === "s")) {
      e.preventDefault();
      e.currentTarget.requestSubmit();
    }
  };

  const save = async (e) => {
    e.preventDefault();
    if (!ready || saving) return;
    setSaving(true);
    setMessage(null);
    try {
      const body = {
        title: title.trim(),
        description,
        difficulty,
        topicTags: withTyped(tags),
        ...Object.fromEntries(LANGUAGES.map((l) => [l.field, code[l.key] || null])),
        testCases: cases.map(({ input, expectedOutput, visible }) => ({ input, expectedOutput, visible })),
      };
      if (editing) {
        await api.put(`/admin/problems/${editing.id}`, body);
        onSaved?.();
        return;
      }
      await api.post("/admin/problems", body);
      setMessage({ ok: true, text: t("admin.added") });
      setTitle("");
      setDescription("");
      setDifficulty("EASY");
      setTags([]);
      setTagText("");
      setCode({ ...DEFAULT_CODE });
      setCases([{ id: nextId.current++, input: "", expectedOutput: "", visible: true }]);
      onSaved?.();
    } catch (err) {
      setMessage({ ok: false, text: err.response?.data?.message || (editing ? "Could not save the changes." : t("admin.addFailed")) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="cz-ap" onSubmit={save} onKeyDown={onShortcut}>
      <div className="cz-ap-main">
        <Card step="1" title="Problem details" sub="What the coder reads">
          <label>
            {t("admin.problemTitle")}
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required />
          </label>
          {title.trim() && duplicate && <small className="cz-ap-error">A problem with this title already exists.</small>}
          <label>
            {t("admin.problemDescription")}
            <textarea rows={8} value={description} onChange={(e) => setDescription(e.target.value)} required
              placeholder="Explain the task, the input format, the output format and the limits." />
          </label>
        </Card>

        <Card step="2" title="Classification" sub="Difficulty and topics">
          <div className="cz-ap-levels" role="group" aria-label="Difficulty">
            {DIFFICULTIES.map((level) => (
              <button type="button" key={level} aria-pressed={difficulty === level}
                className={`${level.toLowerCase()} ${difficulty === level ? "active" : ""}`}
                onClick={() => setDifficulty(level)}>
                {te("difficulty", level)}
              </button>
            ))}
          </div>
          <label>
            Topic tags
            <input value={tagText} onChange={(e) => setTagText(e.target.value)} onBlur={addTags}
              placeholder="Type a tag and press Enter, for example ARRAY"
              onKeyDown={(e) => {
                if ((e.key === "Enter" && !e.ctrlKey && !e.metaKey) || e.key === ",") { e.preventDefault(); addTags(); }
              }} />
          </label>
          <div className="cz-ap-tags">
            {tags.map((tag) => (
              <button type="button" key={tag} onClick={() => setTags(tags.filter((x) => x !== tag))} aria-label={`Remove ${tag}`}>
                {tag} <X size={12} />
              </button>
            ))}
          </div>
        </Card>

        <Card step="3" title="Starter code" sub="Programs read from standard input and print the answer">
          <div className="cz-ap-langs" role="group" aria-label="Language">
            {LANGUAGES.map((l) => (
              <button type="button" key={l.key} aria-pressed={language === l.key}
                className={language === l.key ? "active" : ""} onClick={() => setLanguage(l.key)}>
                {l.label}
              </button>
            ))}
          </div>
          <textarea className="cz-ap-code" rows={12} spellCheck={false} aria-label="Starter code"
            value={code[language]} onChange={(e) => setCode({ ...code, [language]: e.target.value })} />
        </Card>

        <Card step="4" title="Test cases" sub="Sample cases are shown to coders. Hidden cases are only used for judging.">
          {cases.map((c, i) => (
            <TestCaseRow key={c.id} testCase={c} number={i + 1} canRemove={cases.length > 1}
              inputLabel={t("admin.tcInput")} outputLabel={t("admin.tcOutput")}
              onChange={changeCase} onRemove={removeCase} />
          ))}
          <button type="button" className="cz-ap-add" onClick={addCase}><Plus size={16} /> Add test case</button>
        </Card>
      </div>

      <aside className="cz-glass-panel cz-ap-side">
        <h3>{title.trim() || "Untitled problem"}</h3>
        <span className={`cz-ap-diff ${difficulty.toLowerCase()}`}>{te("difficulty", difficulty)}</span>
        <p>{cases.filter((c) => c.visible).length} sample · {cases.filter((c) => !c.visible).length} hidden test cases</p>
        <ul>
          {checks.map((c) => (
            <li key={c.label} className={c.done ? "done" : ""}>
              {c.done ? <Check size={15} /> : <Circle size={15} />} {c.label}
            </li>
          ))}
        </ul>
        {message && <div className={`cz-ap-msg ${message.ok ? "ok" : "bad"}`} role="status">{message.text}</div>}
        <button type="submit" className="cz-ap-save" disabled={!ready || saving}>
          {saving ? "Saving…" : editing ? "Save changes" : t("admin.saveProblem")}
        </button>
        <p>{editing ? "Ctrl + S saves. Refreshing the page discards unsaved changes." : "Ctrl + S saves. Your draft is kept if you refresh this tab."}</p>
      </aside>
    </form>
  );
}
