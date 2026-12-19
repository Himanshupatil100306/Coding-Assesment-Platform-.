import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Search, ArrowUpDown, Filter, Check, CalendarDays } from "lucide-react";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";
import "./ProblemsTab.css";

// "TWO_POINTERS" -> "Two Pointers"
const tagLabel = (tag) =>
  tag.toLowerCase().split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

const DIFFICULTY_ORDER = { EASY: 1, MEDIUM: 2, HARD: 3 };

export default function ProblemsTab({ problems, solvedIds = [], search, onSearchChange }) {
  const { t, te } = useLanguage();
  const [tag, setTag] = useState("ALL");
  const [difficulty, setDifficulty] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [sort, setSort] = useState("number");
  const [showFilters, setShowFilters] = useState(false);
  const [allTags, setAllTags] = useState(false);
  const [rates, setRates] = useState({});
  const searchRef = useRef(null);

  // Ctrl + K focuses the search box of this tab.
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    api.get("/problems/stats").then((res) => setRates(res.data)).catch(() => {});
  }, []);

  const solved = new Set(solvedIds);

  // A problem keeps the same number however the list is filtered or sorted.
  const numbered = [...problems].sort((a, b) => a.id - b.id).map((p, i) => ({ ...p, number: i + 1 }));

  const tagCounts = {};
  numbered.forEach((p) => p.topicTags?.forEach((x) => { tagCounts[x] = (tagCounts[x] || 0) + 1; }));
  const tags = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]);
  const visibleTags = allTags ? tags : tags.slice(0, 7);

  // Same problem for everyone for one local calendar day.
  const now = new Date();
  const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000);
  const daily = numbered.length ? numbered[day % numbered.length] : null;

  const rateOf = (p) => rates[p.id];

  const list = numbered
    .filter((p) =>
      p.title.toLowerCase().includes(search.toLowerCase()) &&
      (tag === "ALL" || p.topicTags?.includes(tag)) &&
      (difficulty === "ALL" || p.difficulty === difficulty) &&
      (status === "ALL" || solved.has(p.id) === (status === "SOLVED")))
    .sort((a, b) => {
      if (sort === "title") return a.title.localeCompare(b.title);
      if (sort === "difficulty") return DIFFICULTY_ORDER[a.difficulty] - DIFFICULTY_ORDER[b.difficulty] || a.number - b.number;
      if (sort === "acceptance") return (rateOf(b) ?? -1) - (rateOf(a) ?? -1) || a.number - b.number;
      return a.number - b.number;
    });

  const solvedCount = numbered.filter((p) => solved.has(p.id)).length;
  const percent = numbered.length ? (solvedCount / numbered.length) * 100 : 0;
  const filtersActive = difficulty !== "ALL" || status !== "ALL";

  const row = (p, isDaily) => (
    <Link key={isDaily ? "daily" : p.id} to={`/problems/${p.id}`} className={`cz-pt-row ${isDaily ? "daily" : ""}`}>
      <span className="cz-pt-status">
        {solved.has(p.id)
          ? <Check size={18} className="cz-pt-check" aria-label="Solved" />
          : isDaily && <CalendarDays size={18} className="cz-pt-cal" aria-label="Today's problem" />}
      </span>
      <span className="cz-pt-title">
        {p.number}. {p.title}
        {isDaily && <small>Today's problem</small>}
      </span>
      <span className="cz-pt-tags">{p.topicTags?.map(tagLabel).join(", ")}</span>
      <span className="cz-pt-rate" title="Acceptance rate">
        {rateOf(p) === undefined ? "—" : `${rateOf(p).toFixed(1)}%`}
      </span>
      <span className={`cz-pt-diff ${p.difficulty.toLowerCase()}`}>{te("difficulty", p.difficulty)}</span>
    </Link>
  );

  return (
    <div className="cz-glass-panel cz-pt">
      <h2>{t("home.codingProblems")} ({list.length})</h2>

      <div className="cz-pt-topics">
        {visibleTags.map(([name, count]) => (
          <button key={name} className={tag === name ? "active" : ""} onClick={() => setTag(tag === name ? "ALL" : name)}>
            {tagLabel(name)} <span>{count}</span>
          </button>
        ))}
        {tags.length > 7 && (
          <button onClick={() => setAllTags(!allTags)}>{allTags ? "Collapse ▴" : "Expand ▾"}</button>
        )}
      </div>

      <div className="cz-pt-toolbar">
        <button className={`cz-pt-pill ${tag === "ALL" ? "active" : ""}`} onClick={() => setTag("ALL")}>All Topics</button>
        <label className="cz-pt-search">
          <Search size={16} />
          <input ref={searchRef} autoFocus={Boolean(search)} value={search} onChange={(e) => onSearchChange(e.target.value)} placeholder={t("home.searchPlaceholder")} />
        </label>
        <label className="cz-pt-sort">
          <ArrowUpDown size={16} />
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by">
            <option value="number">Number</option>
            <option value="title">Title</option>
            <option value="difficulty">Difficulty</option>
            <option value="acceptance">Acceptance</option>
          </select>
        </label>
        <button className="cz-pt-icon" onClick={() => setShowFilters(!showFilters)} aria-label="Filters" aria-expanded={showFilters}>
          <Filter size={16} />
          {filtersActive && <i />}
        </button>
        <div className="cz-pt-progress">
          <span className="cz-pt-ring" style={{ background: `conic-gradient(#22c55e ${percent}%, rgba(148,163,184,0.35) 0)` }} />
          {solvedCount}/{numbered.length} {t("home.solved")}
        </div>
      </div>

      {showFilters && (
        <div className="cz-pt-filters">
          <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="Difficulty">
            <option value="ALL">{t("home.allDifficulties")}</option>
            <option value="EASY">{t("home.easy")}</option>
            <option value="MEDIUM">{t("home.medium")}</option>
            <option value="HARD">{t("home.hard")}</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="ALL">All statuses</option>
            <option value="SOLVED">Solved</option>
            <option value="UNSOLVED">Unsolved</option>
          </select>
          <button onClick={() => { setDifficulty("ALL"); setStatus("ALL"); }}>Reset</button>
        </div>
      )}

      <div className="cz-pt-list">
        {daily && !search && tag === "ALL" && !filtersActive && row(daily, true)}
        {list.map((p) => row(p, false))}
        {list.length === 0 && <p className="cz-pt-empty">No problems match these filters.</p>}
      </div>
    </div>
  );
}
