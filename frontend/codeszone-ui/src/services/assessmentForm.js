export const MAX_PARTICIPANTS = 1000;
const EMAIL = /^[A-Za-z0-9._%+'-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;

export const isEmail = (value) => value.length <= 254 && EMAIL.test(value);

// Accepts typed lists and CSV text: addresses separated by commas, semicolons, tabs, spaces or new lines.
// With csv = true, cells without "@" (headers, names) are skipped instead of reported.
export function addEmails(current, text, csv = false) {
  const list = [...current];
  const seen = new Set(list);
  const invalid = [];
  let duplicates = 0;
  let overLimit = 0;
  for (const raw of String(text).replace(/^﻿/, "").split(/[,;\s]+/)) {
    const email = raw.replace(/^["'<]+|["'>]+$/g, "").toLowerCase();
    if (!email || (csv && !email.includes("@"))) continue;
    if (!isEmail(email)) invalid.push(email);
    else if (seen.has(email)) duplicates += 1;
    else if (list.length >= MAX_PARTICIPANTS) overLimit += 1;
    else {
      seen.add(email);
      list.push(email);
    }
  }
  return { list, added: list.length - current.length, duplicates, invalid, overLimit };
}

export const STEP_FIELDS = [
  ["title", "description", "instructions", "organization", "category", "type", "difficulty"],
  ["examDate", "startTime", "endTime", "durationMinutes", "timeZone", "allowLateEntry", "lateEntryMinutes", "maxAttempts"],
  ["totalMarks", "passingMarks", "negativeMarking", "negativeMarks"],
  ["questionIds"],
  ["participants"],
];

const toMinutes = (time) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

// Quick checks in the browser. The server repeats them (and checks the start is in the future) before publishing.
// Returns field name -> translation key.
export function validate(v) {
  const e = {};
  const whole = (x, min, max) => x !== "" && Number.isInteger(Number(x)) && Number(x) >= min && Number(x) <= max;
  for (const f of ["title", "description", "category", "type", "difficulty", "examDate", "startTime", "endTime", "timeZone"]) {
    if (!String(v[f] ?? "").trim()) e[f] = "af.required";
  }
  const span = v.startTime && v.endTime ? toMinutes(v.endTime) - toMinutes(v.startTime) : null;
  if (span !== null && span <= 0) e.endTime = "af.endAfterStart";
  if (!whole(v.durationMinutes, 1, 600)) e.durationMinutes = "af.badDuration";
  else if (span > 0 && Number(v.durationMinutes) > span) e.durationMinutes = "af.durationTooLong";
  if (v.allowLateEntry && !whole(v.lateEntryMinutes, 1, span > 0 ? span - 1 : 600)) e.lateEntryMinutes = "af.badLate";
  if (!whole(v.maxAttempts, 1, 10)) e.maxAttempts = "af.badAttempts";
  if (!whole(v.totalMarks, 1, 10000)) e.totalMarks = "af.badTotal";
  if (!whole(v.passingMarks, 0, e.totalMarks ? 10000 : Number(v.totalMarks))) e.passingMarks = "af.badPassing";
  if (v.negativeMarking && !(Number(v.negativeMarks) > 0 && Number(v.negativeMarks) <= Number(v.totalMarks))) e.negativeMarks = "af.badNegative";
  if (!v.participants.length) e.participants = "af.needParticipant";
  return e;
}
