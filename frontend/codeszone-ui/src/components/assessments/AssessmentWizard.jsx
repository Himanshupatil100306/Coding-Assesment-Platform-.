import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Rocket, Save } from "lucide-react";
import useLanguage from "../../i18n/useLanguage";
import api from "../../services/api";
import { STEP_FIELDS, validate } from "../../services/assessmentForm";
import { LOCAL_ZONE, ZONES } from "../../services/timeZones";
import { ErrorState, LoadingSkeleton } from "./AssessmentUI";
import ParticipantsStep from "./ParticipantsStep";
import QuestionPicker from "./QuestionPicker";
import { NO_FILTERS, useQuestions } from "./questionList";
import "./Organizer.css";
import "./AssessmentWizard.css";

const FIELDS = {
  title: { type: "text", max: 150 },
  description: { type: "area", max: 2000 },
  instructions: { type: "area", max: 5000 },
  organization: { type: "text", readOnly: true },
  category: { type: "text", max: 100 },
  type: { type: "select", options: ["MCQ", "CODING", "MIXED"] },
  difficulty: { type: "select", options: ["EASY", "MEDIUM", "HARD"] },
  examDate: { type: "date" },
  startTime: { type: "time" },
  endTime: { type: "time" },
  durationMinutes: { type: "number" },
  timeZone: { type: "zone" },
  allowLateEntry: { type: "check" },
  lateEntryMinutes: { type: "number", when: "allowLateEntry" },
  maxAttempts: { type: "number" },
  totalMarks: { type: "number" },
  passingMarks: { type: "number" },
  negativeMarking: { type: "check" },
  negativeMarks: { type: "number", step: "0.01", when: "negativeMarking" },
  randomizeQuestions: { type: "check" },
  allowNavigation: { type: "check" },
  autoSubmit: { type: "check" },
  requireCamera: { type: "check" },
  requireFullScreen: { type: "check" },
};
const CONFIG = [...STEP_FIELDS[2], "randomizeQuestions", "allowNavigation", "autoSubmit", "requireCamera", "requireFullScreen"];
const STEPS = [STEP_FIELDS[0], STEP_FIELDS[1], CONFIG, STEP_FIELDS[3], STEP_FIELDS[4]];
const NAMES = ["basic", "schedule", "config", "questions", "participants", "review"];

const localZone = LOCAL_ZONE;

const EMPTY = {
  title: "", description: "", instructions: "", organization: "", category: "", type: "", difficulty: "",
  examDate: "", startTime: "", endTime: "", durationMinutes: "60", timeZone: localZone,
  allowLateEntry: false, lateEntryMinutes: "", maxAttempts: "1",
  totalMarks: "100", passingMarks: "40", negativeMarking: false, negativeMarks: "",
  randomizeQuestions: false, allowNavigation: true, autoSubmit: true, requireCamera: false, requireFullScreen: false,
  questionIds: [], participants: [],
};

function fromServer(data) {
  const v = { ...EMPTY };
  Object.keys(EMPTY).forEach((k) => {
    if (data[k] !== null && data[k] !== undefined) v[k] = typeof data[k] === "number" ? String(data[k]) : data[k];
  });
  v.startTime = v.startTime.slice(0, 5);
  v.endTime = v.endTime.slice(0, 5);
  return v;
}

function toServer(v) {
  const body = {};
  Object.entries(v).forEach(([k, value]) => { body[k] = value === "" ? null : value; });
  delete body.organization; // taken from the verified application on the server
  if (!v.allowLateEntry) body.lateEntryMinutes = null;
  if (!v.negativeMarking) body.negativeMarks = null;
  return body;
}

function Field({ name, values, error, onChange }) {
  const { t, te } = useLanguage();
  const spec = FIELDS[name];
  if (spec.when && !values[spec.when]) return null;
  const id = `af-${name}`;
  const common = { id, className: "cz-org-input", "aria-invalid": Boolean(error), "aria-describedby": error ? `${id}-error` : undefined };
  const set = (value) => onChange(name, value);

  if (spec.type === "check") {
    return (
      <label className="cz-af-check">
        <input type="checkbox" checked={values[name]} onChange={(e) => set(e.target.checked)} /> {t(`af.f.${name}`)}
      </label>
    );
  }
  const label = (option) => (name === "difficulty" ? te("difficulty", option) : t(`af.type.${option}`));
  return (
    <div className={`cz-org-field${spec.type === "area" || name === "title" ? " wide" : ""}${spec.readOnly ? " locked" : ""}${error ? " has-error" : ""}`}>
      <label htmlFor={id}>{t(`af.f.${name}`)}</label>
      {spec.type === "area" && <textarea {...common} rows={4} maxLength={spec.max} value={values[name]} onChange={(e) => set(e.target.value)} />}
      {spec.type === "area" && <span className="cz-af-count" aria-hidden="true">{values[name].length}/{spec.max}</span>}
      {(spec.type === "select" || spec.type === "zone") && (
        <select {...common} value={values[name]} onChange={(e) => set(e.target.value)}>
          <option value="">{t("org.choose")}</option>
          {spec.type === "zone"
            ? [...new Set([values[name], ...ZONES])].filter(Boolean).map((z) => <option key={z} value={z}>{z}</option>)
            : spec.options.map((o) => <option key={o} value={o}>{label(o)}</option>)}
        </select>
      )}
      {!["area", "select", "zone"].includes(spec.type) && (
        <input {...common} type={spec.type} maxLength={spec.max} step={spec.step} min={spec.type === "number" ? 0 : undefined}
          readOnly={spec.readOnly} value={values[name]} onChange={(e) => set(e.target.value)} />
      )}
      {error && <span id={`${id}-error`} className="cz-org-error">{error}</span>}
    </div>
  );
}

function Review({ values }) {
  const { t, te } = useLanguage();
  const show = (name) => {
    const v = values[name];
    if (FIELDS[name].type === "check") return t(v ? "af.yes" : "af.no");
    if (!v) return "-";
    if (name === "difficulty") return te("difficulty", v);
    if (name === "type") return t(`af.type.${v}`);
    return v;
  };
  const bank = useQuestions(NO_FILTERS);
  const byId = new Map((bank.questions || []).map((q) => [q.id, q]));
  return (
    <div className="cz-as-stack">
      {STEPS.slice(0, 3).map((fields, i) => (
        <div key={NAMES[i]}>
          <h3>{t(`af.step.${NAMES[i]}`)}</h3>
          <dl className="cz-as-facts">
            {fields.filter((f) => !FIELDS[f].when || values[FIELDS[f].when]).map((f) => (
              <div key={f}><dt>{t(`af.f.${f}`)}</dt><dd className="cz-af-pre">{show(f)}</dd></div>
            ))}
          </dl>
        </div>
      ))}
      <div>
        <h3>{t("assess.questions")} ({values.questionIds.length})</h3>
        <ol className="cz-org-docs cz-af-list">{values.questionIds.map((id) => <li key={id}>{byId.get(id)?.title || id}</li>)}</ol>
      </div>
      <div>
        <h3>{t("assess.participants")} ({values.participants.length})</h3>
        <ul className="cz-org-docs cz-af-list">{values.participants.map((p) => <li key={p}>{p}</li>)}</ul>
      </div>
    </div>
  );
}

/** Create a new assessment, or continue editing a draft when editId is given. */
export default function AssessmentWizard({ editId }) {
  const { t } = useLanguage();
  const [values, setValues] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [draftId, setDraftId] = useState(editId || null);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [published, setPublished] = useState(null);

  const load = useCallback(() => {
    const request = editId
      ? api.get(`/assessments/${encodeURIComponent(editId)}`).then((r) => {
          if (r.data.status !== "DRAFT") throw new Error("Not a draft");
          return fromServer(r.data);
        })
      : api.get("/assessments/form-context").then((r) => ({ ...EMPTY, organization: r.data.organization }));
    request.then((v) => { setValues(v); setLoadError(false); }).catch(() => setLoadError(true));
  }, [editId]);

  useEffect(() => { load(); }, [load]);

  if (loadError) return <ErrorState onRetry={() => { setLoadError(false); load(); }} />;
  if (!values) return <LoadingSkeleton />;

  if (published) {
    return (
      <div className="cz-glass-panel cz-as-state" role="status">
        <h2>{t("af.published")}</h2>
        <p className="cz-as-muted">{t("af.id")}: {published.id}</p>
        <p className="cz-as-muted">{t(published.invitationsSending ? "af.invitesSending" : "af.invitesNotSent")}</p>
        <Link className="cz-as-btn primary" to="/assessments/my">{t("assess.my")}</Link>
      </div>
    );
  }

  const change = (name, value) => {
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined }));
    setMessage("");
  };

  const stepOf = (found) => STEPS.findIndex((fields) => fields.some((f) => found[f]));
  const showErrors = (found) => {
    setErrors(found);
    const first = stepOf(found);
    if (first >= 0) setStep(first);
  };
  const translated = (found) => Object.fromEntries(Object.entries(found).map(([k, key]) => [k, t(key)]));

  const next = () => {
    const all = validate(values);
    const here = Object.fromEntries(Object.entries(all).filter(([k]) => STEPS[step].includes(k)));
    setErrors(translated(here));
    if (!Object.keys(here).length) setStep(step + 1);
  };

  const submit = async (publish) => {
    setMessage("");
    if (!values.title.trim()) {
      showErrors({ title: t("af.required") });
      return;
    }
    if (publish) {
      const found = validate(values);
      if (Object.keys(found).length) {
        showErrors(translated(found));
        setMessage(t("af.fix"));
        return;
      }
      if (!window.confirm(t("af.confirmPublish", { n: values.participants.length }))) return;
    }
    setBusy(true);
    try {
      const saved = draftId
        ? await api.put(`/assessments/${encodeURIComponent(draftId)}`, toServer(values))
        : await api.post("/assessments", toServer(values));
      setDraftId(saved.data.id); // later saves update this draft instead of creating another
      if (publish) {
        const res = await api.post(`/assessments/${encodeURIComponent(saved.data.id)}/publish`);
        setPublished(res.data);
      } else {
        setMessage(t("af.saved", { id: saved.data.id }));
      }
    } catch (err) {
      const fields = err.response?.data?.fields;
      if (fields) showErrors(fields);
      setMessage(err.response?.data?.message || t("org.failed"));
    } finally {
      setBusy(false);
    }
  };

  const review = step === NAMES.length - 1;

  return (
    <form className="cz-as-stack" onSubmit={(e) => e.preventDefault()} noValidate>
      <ol className="cz-af-steps">
        {NAMES.map((n, i) => (
          <li key={n} className={i < step ? "done" : i === step ? "active" : ""}>
            <button type="button" aria-current={i === step ? "step" : undefined} onClick={() => setStep(i)}>
              <span className="cz-af-dot" aria-hidden="true">{i < step ? "✓" : i + 1}</span>
              <span className="cz-af-name">{t(`af.step.${n}`)}</span>
            </button>
          </li>
        ))}
      </ol>
      <fieldset className="cz-glass-panel cz-org-group" disabled={busy}>
        <legend>{t(`af.step.${NAMES[step]}`)}</legend>
        {step < 3 && (
          <div className="cz-org-grid">
            {STEPS[step].map((f) => <Field key={f} name={f} values={values} error={errors[f]} onChange={change} />)}
          </div>
        )}
        {NAMES[step] === "questions" && (
          <QuestionPicker ids={values.questionIds} totalMarks={values.totalMarks} error={errors.questionIds}
            onChange={(ids) => change("questionIds", ids)} onUseTotal={(marks) => change("totalMarks", marks)} />
        )}
        {NAMES[step] === "participants" && <ParticipantsStep list={values.participants} error={errors.participants} onChange={(list) => change("participants", list)} />}
        {review && <Review values={values} />}
      </fieldset>
      {message && <p className="cz-as-muted" role="alert">{message}</p>}
      <div className="cz-as-filters cz-af-actions">
        {step > 0 && <button type="button" className="cz-as-btn" disabled={busy} onClick={() => setStep(step - 1)}><ArrowLeft size={16} aria-hidden="true" /> {t("af.back")}</button>}
        {!review && <button type="button" className="cz-as-btn primary" disabled={busy} onClick={next}>{t("af.next")} <ArrowRight size={16} aria-hidden="true" /></button>}
        <button type="button" className="cz-as-btn" disabled={busy} onClick={() => submit(false)}><Save size={16} aria-hidden="true" /> {t("af.saveDraft")}</button>
        {review && <button type="button" className="cz-as-btn primary" disabled={busy} onClick={() => submit(true)}><Rocket size={16} aria-hidden="true" /> {t("af.publish")}</button>}
      </div>
    </form>
  );
}
