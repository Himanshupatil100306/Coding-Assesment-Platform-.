import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import useLanguage from "../i18n/useLanguage";

export default function Problems() {
  const { t, te } = useLanguage();
  const [problems, setProblems] = useState([]);
  const [search, setSearch] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("ALL");

  useEffect(() => {
    api.get("/problems")
      .then((res) => setProblems(res.data))
      .catch((err) => console.error(err));
  }, []);

  const filtered = problems.filter((p) => {
    const matchesSearch = p.title.toLowerCase().includes(search.toLowerCase());
    const matchesDiff = difficultyFilter === "ALL" || p.difficulty === difficultyFilter;
    return matchesSearch && matchesDiff;
  });

  const badgeColor = (diff) => {
    if (diff === "EASY") return "#4ade80";
    if (diff === "MEDIUM") return "#facc15";
    return "#f87171";
  };

  return (
    <div style={{ padding: "30px", background: "#0f172a", minHeight: "90vh", color: "#fff" }}>
      <div style={{ maxWidth: "1000px", margin: "0 auto" }}>
        <h2>{t("problems.title")}</h2>

        <div style={{ display: "flex", gap: "15px", marginBottom: "20px" }}>
          <input
            type="text" placeholder={t("problems.searchPlaceholder")} value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ flex: 1, padding: "10px", borderRadius: "6px", border: "1px solid #334155", background: "#1e293b", color: "#fff" }}
          />
          <select
            value={difficultyFilter} onChange={(e) => setDifficultyFilter(e.target.value)}
            style={{ padding: "10px", borderRadius: "6px", border: "1px solid #334155", background: "#1e293b", color: "#fff" }}
          >
            <option value="ALL">{t("home.allDifficulties")}</option>
            <option value="EASY">{t("home.easy")}</option>
            <option value="MEDIUM">{t("home.medium")}</option>
            <option value="HARD">{t("home.hard")}</option>
          </select>
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse", background: "#1e293b", borderRadius: "8px", overflow: "hidden" }}>
          <thead>
            <tr style={{ background: "#334155", textAlign: "left" }}>
              <th style={{ padding: "14px" }}>#</th>
              <th style={{ padding: "14px" }}>{t("problems.colTitle")}</th>
              <th style={{ padding: "14px" }}>{t("problems.colTags")}</th>
              <th style={{ padding: "14px" }}>{t("problems.colDifficulty")}</th>
              <th style={{ padding: "14px" }}>{t("problems.colAction")}</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((prob, idx) => (
              <tr key={prob.id} style={{ borderBottom: "1px solid #334155" }}>
                <td style={{ padding: "14px" }}>{idx + 1}</td>
                <td style={{ padding: "14px", fontWeight: "bold" }}>{prob.title}</td>
                <td style={{ padding: "14px", fontSize: "13px", color: "#94a3b8" }}>
                  {prob.topicTags?.join(", ")}
                </td>
                <td style={{ padding: "14px", color: badgeColor(prob.difficulty), fontWeight: "bold" }}>
                  {te("difficulty", prob.difficulty)}
                </td>
                <td style={{ padding: "14px" }}>
                  <Link to={`/problems/${prob.id}`} style={{
                    background: "#38bdf8", color: "#0f172a", padding: "6px 14px", borderRadius: "4px", textDecoration: "none", fontWeight: "bold"
                  }}>
                    {t("problems.solve")}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}