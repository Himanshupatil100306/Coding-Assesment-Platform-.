export const TYPES = ["MCQ", "CODING", "SQL", "OUTPUT", "SUBJECTIVE"];
export const DIFFICULTIES = ["EASY", "MEDIUM", "HARD"];
// Same list as the server and the existing judge.
export const LANGUAGES = ["java", "python", "cpp", "javascript", "csharp", "rust"];

export function emptyQuestion() {
  return {
    type: "MCQ", title: "", category: "", difficulty: "EASY", marks: "1", negativeMarks: "0", timeLimitSeconds: "",
    content: {
      description: "", instructions: "",
      options: [{ text: "", correct: false }, { text: "", correct: false }], explanation: "",
      inputFormat: "", outputFormat: "", constraints: "",
      sampleCases: [{ input: "", output: "" }], hiddenCases: [{ input: "", output: "" }],
      languages: ["java"], starterCode: {}, executionTimeLimitMs: "2000", memoryLimitMb: "256",
      schemaSql: "", expectedResult: "", hiddenData: "",
      codeSnippet: "", expectedOutput: "", modelAnswer: "",
    },
  };
}

export function fromServer(data) {
  const q = emptyQuestion();
  for (const key of ["type", "title", "category", "difficulty", "marks", "negativeMarks", "timeLimitSeconds"]) {
    if (data[key] !== null && data[key] !== undefined) q[key] = String(data[key]);
  }
  for (const [key, value] of Object.entries(data.content || {})) {
    const unused = value === null || value === "" || (Array.isArray(value) && !value.length);
    if (!unused) q.content[key] = typeof value === "number" ? String(value) : value;
  }
  return q;
}

const number = (v) => (v === "" || v === null ? null : Number(v));

export function toServer(q) {
  return {
    ...q,
    marks: number(q.marks),
    negativeMarks: number(q.negativeMarks),
    timeLimitSeconds: number(q.timeLimitSeconds),
    content: {
      ...q.content,
      executionTimeLimitMs: number(q.content.executionTimeLimitMs),
      memoryLimitMb: number(q.content.memoryLimitMb),
    },
  };
}

// Quick browser checks; the server repeats them all. Returns field name -> translation key.
export function validateQuestion(q) {
  const e = {};
  const c = q.content;
  const blank = (s) => !String(s ?? "").trim();
  const whole = (x, min, max) => x !== "" && Number.isInteger(Number(x)) && Number(x) >= min && Number(x) <= max;
  if (blank(q.title)) e.title = "af.required";
  if (blank(c.description)) e.description = "af.required";
  if (!whole(q.marks, 1, 1000)) e.marks = "qb.badMarks";
  const negative = Number(q.negativeMarks || 0);
  if (!(negative >= 0 && negative <= Number(q.marks))) e.negativeMarks = "qb.badNegative";
  if (q.timeLimitSeconds !== "" && !whole(q.timeLimitSeconds, 10, 36000)) e.timeLimitSeconds = "qb.badTime";
  if (q.type === "MCQ") {
    const texts = c.options.map((o) => o.text.trim());
    if (texts.length < 2 || texts.length > 10 || texts.some((x) => !x) || new Set(texts).size !== texts.length) e.options = "qb.badOptions";
    else if (!c.options.some((o) => o.correct)) e.options = "qb.noCorrect";
  }
  if (q.type === "CODING") {
    for (const f of ["inputFormat", "outputFormat", "constraints"]) if (blank(c[f])) e[f] = "af.required";
    for (const f of ["sampleCases", "hiddenCases"]) {
      if (!c[f].length || c[f].length > 50 || c[f].some((t) => blank(t.output))) e[f] = "qb.badCases";
    }
    if (!c.languages.length) e.languages = "qb.badLanguages";
    if (!whole(c.executionTimeLimitMs, 100, 6000)) e.executionTimeLimitMs = "qb.badExec";
    if (!whole(c.memoryLimitMb, 16, 512)) e.memoryLimitMb = "qb.badMemory";
  }
  if (q.type === "SQL") for (const f of ["schemaSql", "expectedResult", "hiddenData"]) if (blank(c[f])) e[f] = "af.required";
  if (q.type === "OUTPUT") for (const f of ["codeSnippet", "expectedOutput"]) if (blank(c[f])) e[f] = "af.required";
  return e;
}
