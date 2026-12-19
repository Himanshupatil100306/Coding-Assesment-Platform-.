import React, { useCallback, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { CalendarClock, ClipboardList, PlayCircle, Plus, Users } from "lucide-react";
import useLanguage from "../../i18n/useLanguage";
import { useAssessments } from "../../services/assessments";
import {
  ActivityList, CardList, DetailsDialog, EmptyState, ErrorState,
  LoadingSkeleton, ResultsTable, Section, StatCard,
} from "./AssessmentUI";
import { ASSESSMENT_SECTIONS } from "./sections";
import CreateGate from "./CreateGate";
import OrganizerApplication from "./OrganizerApplication";
import AssessmentWizard from "./AssessmentWizard";
import QuestionBank from "./QuestionBank";
import Invitations from "./Invitations";
import ResultsView from "./ResultsView";
import api from "../../services/api";
import "./AssessmentPolish.css";
import "./AssessmentOverview.css";
import "./AssessmentButtons.css";

const FILTERS = ["ALL", "DRAFT", "SCHEDULED", "LIVE", "COMPLETED", "CANCELLED"];

const time = (a) => (a.examDate ? new Date(a.examDate).getTime() : 0);

function ComingSoon({ title }) {
  const { t } = useLanguage();
  return (
    <div className="cz-glass-panel cz-as-state">
      <div className="cz-as-state-icon" aria-hidden="true"><ClipboardList size={34} /></div>
      <h2>{t("assess.soon.title", { section: title })}</h2>
      <p className="cz-as-muted">{t("assess.soon.text")}</p>
      <Link className="cz-as-btn primary" to="/assessments">{t("assess.soon.back")}</Link>
    </div>
  );
}

function DataView({ section }) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [filter, setFilter] = useState("ALL");
  const [selected, setSelected] = useState(null);

  const handleUnauthorized = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login", { replace: true });
  }, [navigate]);

  const { loading, error, data, retry } = useAssessments(handleUnauthorized);
  const [actionError, setActionError] = useState("");

  const act = async (method, url, confirmKey) => {
    if (!window.confirm(t(confirmKey))) return;
    setActionError("");
    setSelected(null);
    try {
      await api[method](url);
      retry();
    } catch (err) {
      setActionError(err.response?.data?.message || t("org.failed"));
    }
  };

  if (loading) return <LoadingSkeleton />;
  if (error) return <ErrorState onRetry={retry} />;

  const { assessments, results, activity } = data;
  const upcoming = assessments.filter((a) => a.status === "SCHEDULED").sort((a, b) => time(a) - time(b));
  const active = assessments.filter((a) => a.status === "LIVE");
  const create = () => navigate("/assessments/create");

  const stats = [
    ["total", "purple", <ClipboardList size={22} />, assessments.length],
    ["active", "teal", <PlayCircle size={22} />, active.length],
    ["upcoming", "amber", <CalendarClock size={22} />, upcoming.length],
    ["participants", "blue", <Users size={22} />, assessments.reduce((sum, a) => sum + (a.participants || 0), 0)],
  ];

  const viewAll = <Link className="cz-as-link" to="/assessments/my">{t("assess.viewAll")}</Link>;
  const shown = filter === "ALL" ? assessments : assessments.filter((a) => a.status === filter);

  return (
    <div className="cz-as-stack">
      {actionError && <p className="cz-as-muted" role="alert">{actionError}</p>}
      {section === "overview" && (
        <>
          <div className="cz-stats-grid">
            {stats.map(([key, tone, icon, value]) => (
              <StatCard key={key} tone={tone} icon={icon} value={value} label={t(`assess.stat.${key}`)} hint={t(`assess.hint.${key}`)} />
            ))}
          </div>
          {!assessments.length && <EmptyState onCreate={create} />}
          <Section title={t("assess.sec.recent")} action={viewAll}>
            {/* the API is expected to return the newest assessments first */}
            <CardList items={assessments.slice(0, 4)} onView={setSelected} emptyText={t("assess.empty.section")} />
          </Section>
          <Section title={t("assess.sec.upcoming")}>
            <CardList items={upcoming.slice(0, 4)} onView={setSelected} emptyText={t("assess.empty.section")} />
          </Section>
          <div className="cz-as-columns">
            <Section title={t("assess.sec.results")}><ResultsTable rows={results.slice(0, 5)} /></Section>
            <Section title={t("assess.sec.activity")}><ActivityList items={activity.slice(0, 6)} /></Section>
          </div>
        </>
      )}

      {section === "my" && (!assessments.length ? <EmptyState onCreate={create} /> : (
        <>
          <div className="cz-as-filters" role="group" aria-label={t("assess.my")}>
            {FILTERS.map((f) => (
              <button key={f} type="button" className={`cz-as-btn ${filter === f ? "primary" : ""}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {t(f === "ALL" ? "assess.filter.ALL" : `assess.status.${f}`)}
              </button>
            ))}
          </div>
          <CardList items={shown} onView={setSelected} emptyText={t("assess.empty.filter")} />
        </>
      ))}

      {section === "results" && <ResultsView rows={results} />}

      {selected && (
        <DetailsDialog item={selected} onClose={() => setSelected(null)}>
          {selected.status === "DRAFT" && (
            <>
              <Link className="cz-as-btn primary" to={`/assessments/edit/${selected.id}`}>{t("af.edit")}</Link>
              <button type="button" className="cz-as-btn" onClick={() => act("delete", `/assessments/${selected.id}`, "af.confirmDelete")}>{t("af.delete")}</button>
            </>
          )}
          {["SCHEDULED", "LIVE"].includes(selected.status) && (
            <button type="button" className="cz-as-btn" onClick={() => act("post", `/assessments/${selected.id}/cancel`, "af.confirmCancel")}>{t("af.cancel")}</button>
          )}
        </DetailsDialog>
      )}
    </div>
  );
}

export default function AssessmentsModule() {
  const { t } = useLanguage();
  const { pathname } = useLocation();
  const path = pathname.replace(/\/+$/, "");
  const editId = path.match(/^\/assessments\/edit\/([A-Za-z0-9-]+)$/)?.[1];
  const current = ASSESSMENT_SECTIONS.find((s) => (editId ? s.id === "create" : s.path === path));

  if (!current) return <Navigate to="/assessments" replace />;

  const title = t(`assess.${current.id}`);
  const hasData = ["overview", "my", "results"].includes(current.id);

  return (
    <div className="cz-as-stack">
      <div className="cz-as-head">
        <div>
          <h1 className="cz-as-title">{current.id === "overview" ? t("assess.nav") : title}</h1>
          <p className="cz-as-muted">{t(current.id === "organizer" ? "org.subtitle" : "assess.subtitle")}</p>
        </div>
        {current.id !== "create" && current.id !== "organizer" && (
          <Link className="cz-as-btn primary" to="/assessments/create">
            <Plus size={16} aria-hidden="true" /> {t("assess.create")}
          </Link>
        )}
      </div>
      {current.id === "organizer" && <OrganizerApplication />}
      {current.id === "create" && <CreateGate><AssessmentWizard key={editId || "new"} editId={editId} /></CreateGate>}
      {current.id === "bank" && <CreateGate><QuestionBank /></CreateGate>}
      {current.id === "invitations" && <Invitations />}
      {hasData && <DataView key={current.id} section={current.id} />}
      {!hasData && !["create", "organizer", "bank", "invitations"].includes(current.id) && <ComingSoon title={title} />}
    </div>
  );
}
