import React, { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, ChevronLeft, ChevronRight, Code2, Eye, Layers, Lightbulb, Pencil, Plus, Search, Trash2 } from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import "./ContestsOverview.css"; // shared header and stat card style
import "./AdminHintsEditorials.css";

const EMPTY_EDITORIAL = { approach: "", algorithm: "", timeComplexity: "", spaceComplexity: "", solutionCode: "" };
const LIMITS = { approach: 10000, algorithm: 10000, timeComplexity: 200, spaceComplexity: 200, solutionCode: 100000 };
const FILTERS = [
  { key: "all", label: "All" },
  { key: "noHints", label: "Need hints" },
  { key: "noEditorial", label: "Need editorial" },
];

const toForm = (e) => Object.fromEntries(Object.keys(EMPTY_EDITORIAL).map((k) => [k, e?.[k] || ""]));

export default function AdminHintsEditorials({ problems }) {
  const { t } = useLanguage();
  const selectedRef = useRef(null); // lets late responses for a previously selected problem be ignored

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [summary, setSummary] = useState(null);
  const [selected, setSelected] = useState(null);
  const [tab, setTab] = useState("hints"); // hints | editorial
  const [loaded, setLoaded] = useState(false);
  const [hints, setHints] = useState([]);
  const [editorial, setEditorial] = useState(EMPTY_EDITORIAL);
  const [saved, setSaved] = useState(EMPTY_EDITORIAL); // what the server has, to spot unsaved changes
  const [hasEditorial, setHasEditorial] = useState(false);
  const [preview, setPreview] = useState(false);
  const [draft, setDraft] = useState(null); // null = closed; { id: null | number, content, original }
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: "", error: false });

  const fail = (err) => setMsg({ text: err.response?.data?.message || t("comp.err.generic"), error: true });

  const summaryRequest = useRef(0); // only the newest answer is used
  const loadSummary = useCallback(async () => {
    const request = ++summaryRequest.current;
    let result = null;
    try {
      result = (await api.get("/admin/learn/summary")).data;
    } catch {
      // Backend without the summary endpoint: read each problem instead, using the call the editor already uses
      try {
        const all = await Promise.all(problems.map(async (p) => ({ id: p.id, ...(await api.get(`/admin/learn/${p.id}`)).data })));
        result = {
          hints: Object.fromEntries(all.map((x) => [x.id, (x.hints || []).length])),
          editorials: all.filter((x) => x.editorial).map((x) => x.id),
        };
      } catch {
        result = null;
      }
    }
    if (request === summaryRequest.current) setSummary(result);
  }, [problems]);
  useEffect(() => { loadSummary(); }, [loadSummary]);

  const hintCount = (id) => summary?.hints?.[id] || 0;
  const editorialIds = new Set(summary?.editorials || []);

  const dirtyEditorial = Object.keys(EMPTY_EDITORIAL).some((k) => editorial[k] !== saved[k]);
  const dirty = dirtyEditorial || Boolean(draft && draft.content !== draft.original);

  // closing or refreshing the tab warns while something is unsaved
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // only = "hints" reloads just the hint list, so unsaved editorial text is not overwritten
  const load = async (problemId, only) => {
    try {
      const res = await api.get(`/admin/learn/${problemId}`);
      if (selectedRef.current !== problemId) return;
      if (only !== "editorial") setHints(res.data.hints || []);
      if (only !== "hints") {
        const form = toForm(res.data.editorial);
        setHasEditorial(Boolean(res.data.editorial));
        setEditorial(form);
        setSaved(form);
      }
      setLoaded(true);
    } catch (err) {
      if (selectedRef.current === problemId) fail(err);
    }
  };

  const selectProblem = (problem) => {
    if (!problem || problem.id === selected?.id) return;
    if (dirty && !window.confirm("You have unsaved changes. Discard them?")) return;
    selectedRef.current = problem.id;
    setSelected(problem);
    setLoaded(false);
    setHints([]);
    setEditorial(EMPTY_EDITORIAL);
    setSaved(EMPTY_EDITORIAL);
    setHasEditorial(false);
    setPreview(false);
    setDraft(null);
    setMsg({ text: "", error: false });
    load(problem.id);
  };

  // Runs one save/delete request, then reloads that section.
  const change = async (request, successKey, section) => {
    const problemId = selected.id;
    setBusy(true);
    setMsg({ text: "", error: false });
    try {
      await request();
      loadSummary();
      if (selectedRef.current !== problemId) return;
      if (section === "hints") setDraft(null);
      setMsg({ text: t(successKey), error: false });
      await load(problemId, section);
    } catch (err) {
      if (selectedRef.current === problemId) fail(err);
    } finally {
      setBusy(false);
    }
  };

  const saveHint = (e) => {
    e.preventDefault();
    change(
      () => draft.id
        ? api.put(`/admin/learn/hints/${draft.id}`, { content: draft.content })
        : api.post(`/admin/learn/${selected.id}/hints`, { content: draft.content }),
      "learn.hintSaved",
      "hints"
    );
  };

  const deleteHint = (hintId) => {
    if (!window.confirm(t("learn.confirmDeleteHint"))) return;
    change(() => api.delete(`/admin/learn/hints/${hintId}`), "learn.hintDeleted", "hints");
  };

  const saveEditorial = (e) => {
    e.preventDefault();
    change(() => api.put(`/admin/learn/${selected.id}/editorial`, editorial), "learn.editorialSaved", "editorial");
  };

  const deleteEditorial = () => {
    if (!window.confirm(t("learn.confirmDeleteEditorial"))) return;
    change(() => api.delete(`/admin/learn/${selected.id}/editorial`), "learn.editorialDeleted", "editorial");
  };

  const matches = problems.filter((p) =>
    p.title.toLowerCase().includes(search.trim().toLowerCase()) &&
    (filter !== "noHints" || hintCount(p.id) === 0) &&
    (filter !== "noEditorial" || !editorialIds.has(p.id)));

  const index = matches.findIndex((p) => p.id === selected?.id);

  const stats = [
    { tone: "purple", icon: Code2, label: "Total Problems", value: problems.length, sub: "In the problem bank" },
    { tone: "teal", icon: Lightbulb, label: "With Hints", value: summary ? problems.filter((p) => hintCount(p.id) > 0).length : "–", sub: "Problems that have hints" },
    { tone: "amber", icon: BookOpen, label: "With Editorial", value: summary ? problems.filter((p) => editorialIds.has(p.id)).length : "–", sub: "Explained solutions" },
    { tone: "blue", icon: Layers, label: "Total Hints", value: summary ? problems.reduce((sum, p) => sum + hintCount(p.id), 0) : "–", sub: "Across all problems" },
  ];

  const field = (name, labelKey, rows, required, className = "") => (
    <label>
      <span>{t(labelKey)}<small>{editorial[name].length}/{LIMITS[name]}</small></span>
      <textarea rows={rows} required={required} maxLength={LIMITS[name]} className={className}
        spellCheck={name !== "solutionCode"} value={editorial[name]}
        onChange={(e) => setEditorial({ ...editorial, [name]: e.target.value })} />
    </label>
  );

  return (
    <div className="cz-he">
      <div className="cz-ct-head">
        <h2>{t("learn.manageTitle")}</h2>
        <p>{t("learn.manageSub")}</p>
      </div>

      <div className="cz-ct">
        <section className="cz-stats-grid">
          {stats.map(({ tone, icon: Icon, label, value, sub }) => (
            <div className={`cz-stat-card ${tone}`} key={tone}>
              <div className="cz-stat-top">
                <div className="cz-stat-icon"><Icon size={22} aria-hidden="true" /></div>
                <div>
                  <div className="cz-ct-label">{label}</div>
                  <div className="cz-stat-value">{value}</div>
                </div>
              </div>
              <div className="cz-stat-sub">{sub}</div>
            </div>
          ))}
        </section>
      </div>

      {!summary && (
        <div className="cz-he-note" role="status">
          Content counts are not loaded yet. If this message stays, check that the backend is running, then <button type="button" onClick={loadSummary}>try again</button>
        </div>
      )}

      <div className="cz-he-layout">
        <aside className="cz-glass-panel cz-he-list">
          <h3 className="cz-ct-title">Problems ({matches.length})</h3>
          <div className="cz-he-search">
            <Search size={16} />
            <input aria-label={t("acomp.searchProblems")} placeholder={t("acomp.searchProblems")}
              value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="cz-he-filters">
            {FILTERS.map((f) => (
              <button type="button" key={f.key} className={filter === f.key ? "active" : ""}
                aria-pressed={filter === f.key} disabled={!summary && f.key !== "all"} onClick={() => setFilter(f.key)}>{f.label}</button>
            ))}
          </div>
          <div className="cz-he-items">
            {matches.map((p) => (
              <button type="button" key={p.id} className={selected?.id === p.id ? "active" : ""} onClick={() => selectProblem(p)}>
                <span>#{p.id} {p.title}</span>
                <small>
                  <em className={hintCount(p.id) ? "on" : ""}><Lightbulb size={12} /> {summary ? hintCount(p.id) : "–"}</em>
                  <em className={editorialIds.has(p.id) ? "on" : ""}><BookOpen size={12} /> {!summary ? "–" : editorialIds.has(p.id) ? "Yes" : "No"}</em>
                </small>
              </button>
            ))}
            {matches.length === 0 && <p className="cz-he-muted">{t("admin.noProblems")}</p>}
          </div>
        </aside>

        <section className="cz-glass-panel cz-he-work">
          <h3 className="cz-ct-title">Content Editor</h3>
          {!selected ? (
            <div className="cz-he-empty">
              <BookOpen size={34} />
              <p>{t("learn.selectProblem")}</p>
            </div>
          ) : (
            <>
              <header>
                <h3>#{selected.id} {selected.title}</h3>
                <button type="button" aria-label="Previous problem" disabled={index <= 0}
                  onClick={() => selectProblem(matches[index - 1])}><ChevronLeft size={16} /></button>
                <button type="button" aria-label="Next problem" disabled={index < 0 || index >= matches.length - 1}
                  onClick={() => selectProblem(matches[index + 1])}><ChevronRight size={16} /></button>
              </header>

              <nav>
                <button type="button" className={tab === "hints" ? "active" : ""} onClick={() => setTab("hints")}>
                  {t("learn.manageHints")} ({hints.length})
                </button>
                <button type="button" className={tab === "editorial" ? "active" : ""} onClick={() => setTab("editorial")}>
                  {t("learn.manageEditorials")}{dirtyEditorial ? " •" : ""}
                </button>
              </nav>

              {msg.text && <div role="status" className={`cz-he-msg ${msg.error ? "bad" : "ok"}`}>{msg.text}</div>}
              {!loaded && !msg.error && <p className="cz-he-muted">{t("learn.loading")}</p>}

              {loaded && tab === "hints" && (
                <>
                  {hints.map((h, i) => (
                    <article key={h.id}>
                      <b>{t("learn.hintN", { n: i + 1 })}</b>
                      <p>{h.content}</p>
                      <div className="cz-he-actions">
                        <button type="button" onClick={() => setDraft({ id: h.id, content: h.content, original: h.content })}>
                          <Pencil size={14} /> {t("acomp.edit")}
                        </button>
                        <button type="button" className="danger" disabled={busy} onClick={() => deleteHint(h.id)}>
                          <Trash2 size={14} /> {t("acomp.delete")}
                        </button>
                      </div>
                    </article>
                  ))}
                  {hints.length === 0 && !draft && <p className="cz-he-muted">{t("learn.noHints")}</p>}

                  {draft ? (
                    <form onSubmit={saveHint}>
                      <textarea aria-label={t("learn.hintPlaceholder")} placeholder={t("learn.hintPlaceholder")}
                        rows={4} required maxLength={10000} autoFocus value={draft.content}
                        onChange={(e) => setDraft({ ...draft, content: e.target.value })} />
                      <div className="cz-he-actions">
                        <small className="cz-he-muted">{draft.content.length}/10000</small>
                        <button type="button" onClick={() => setDraft(null)}>{t("acomp.cancel")}</button>
                        <button type="submit" className="primary" disabled={busy}>{t("acomp.save")}</button>
                      </div>
                    </form>
                  ) : (
                    <button type="button" className="cz-he-add" onClick={() => setDraft({ id: null, content: "", original: "" })}>
                      <Plus size={16} /> {t("learn.addHint")}
                    </button>
                  )}
                </>
              )}

              {loaded && tab === "editorial" && (
                <form onSubmit={saveEditorial}>
                  <div className="cz-he-actions">
                    <small className="cz-he-muted">{dirtyEditorial ? "Unsaved changes" : hasEditorial ? "Saved" : "Not written yet"}</small>
                    <button type="button" onClick={() => setPreview(!preview)}>
                      {preview ? <><Pencil size={14} /> {t("acomp.edit")}</> : <><Eye size={14} /> Preview</>}
                    </button>
                  </div>

                  {preview ? (
                    <article>
                      {[["learn.approach", "approach"], ["learn.algorithm", "algorithm"], ["learn.time", "timeComplexity"],
                        ["learn.space", "spaceComplexity"], ["learn.solution", "solutionCode"]].map(([label, key]) => (
                        editorial[key] && (
                          <div key={key}>
                            <b>{t(label)}</b>
                            {key === "solutionCode" ? <pre>{editorial[key]}</pre> : <p>{editorial[key]}</p>}
                          </div>
                        )
                      ))}
                    </article>
                  ) : (
                    <>
                      {field("approach", "learn.approach", 2, true)}
                      {field("algorithm", "learn.algorithm", 8, true)}
                      <div className="cz-he-pair">
                        {field("timeComplexity", "learn.time", 1, false)}
                        {field("spaceComplexity", "learn.space", 1, false)}
                      </div>
                      {field("solutionCode", "learn.solution", 12, false, "code")}
                    </>
                  )}

                  <div className="cz-he-actions">
                    {hasEditorial && (
                      <button type="button" className="danger" disabled={busy} onClick={deleteEditorial}>
                        <Trash2 size={14} /> {t("acomp.delete")}
                      </button>
                    )}
                    {!preview && <button type="submit" className="primary" disabled={busy || !dirtyEditorial}>{t("learn.saveEditorial")}</button>}
                  </div>
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
