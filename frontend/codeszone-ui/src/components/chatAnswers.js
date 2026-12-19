import api from "../services/api";
import { formatDateTime, liveStatus } from "../services/competitionUtils";

// To teach the assistant something new, add an entry to HELP: words to look for, and the reply.
const HELP = [
  { words: /password/i, text: "Open Settings and use the Security card to enter your current and new password. If you forgot it, use “Forgot password” on the login page.", tab: "settings" },
  { words: /delete|deactivate/i, text: "Open Settings and go to the Danger zone card. It asks for your email, then switches your account off.", tab: "settings" },
  { words: /profile|display name|change.*name|github|linkedin|phone/i, text: "You can edit your name, links, experience, skills and phone number in Profile Settings.", tab: "profile" },
  { words: /font size|word wrap|minimap|editor (theme|setting)|default language|assistant (button|position)|hide.*(assistant|chat)/i, text: "Open Settings. The Code editor card has the default language, font size, theme, word wrap and minimap. The Assistant card can hide the chat button or reset its position.", tab: "settings" },
  { words: /theme|dark|light mode/i, text: "Use the sun and moon switch in the top bar, or choose a theme in Settings under Appearance.", tab: "settings" },
  { words: /hindi|marathi|translat|change.*language/i, text: "Use the language button at the bottom right, or choose a language in Settings under Appearance. Some newer labels are still English only.", tab: "settings" },
  { words: /how.*(solve|submit|run)|run.*code/i, text: "Open a problem, choose a language and write your code. Run checks the sample cases. Submit checks every case and saves your result. Your program reads standard input and prints the answer.", tab: "problems" },
  { words: /which language|languages|supported/i, text: "You can solve problems in Python, Java, C++, JavaScript, C# and Rust." },
  { words: /hint|editorial|lock/i, text: "Editorial and Hints are tabs on the problem page. A lock icon means they are not open to you yet." },
  { words: /assessment|invitation|exam|organi[sz]er/i, text: "Open Assessments in the sidebar. You will find your assessments, invitations, results, the question bank and the organizer request there." },
  { words: /point|scor/i, text: "Each different problem you solve earns 2 points. Daily, weekly and monthly boards count a problem only when you first solve it.", tab: "leaderboard" },
];

export const SUGGESTIONS = ["My profile", "My progress", "My recent submissions", "Upcoming contests", "My certificates", "What should I solve?"];

// Optional details the user filled in under Settings
const PROFILE_FIELDS = [
  ["gender", /\bgender\b/i, "Gender"],
  ["location", /location|where.*(live|from)|\bcity\b|address/i, "Location"],
  ["birthday", /birth|\bdob\b/i, "Birthday"],
  ["website", /my website|portfolio/i, "Website"],
  ["github", /github/i, "GitHub"],
  ["linkedin", /linked ?in/i, "LinkedIn"],
  ["x", /twitter|my x\b/i, "X"],
  ["readme", /read ?me|\bbio\b|about me/i, "ReadMe"],
  ["work", /\bwork\b|\bjob\b|company|experience/i, "Work"],
  ["education", /education|college|school|degree/i, "Education"],
  ["skills", /skills?\b/i, "Skills"],
  ["phone", /phone|mobile|contact number/i, "Phone"],
];

/** Questions about the logged-in user's own account. Returns null for anything else. */
async function accountAnswer(q, user) {
  if (/password/i.test(q)) return null; // never shown; HELP explains how to change it
  // profile words only count when the user asks about themselves, so "how does scoring work" is not read as Work
  const aboutMe = /\b(my|i|me)\b/i.test(q);
  const field = aboutMe ? PROFILE_FIELDS.find(([, words]) => words.test(q)) : null;
  const name = /user ?name|\bmy name\b|who am i/i.test(q);
  const email = aboutMe && /e-?mail|mail id/i.test(q);
  const id = /\bmy id\b|user id|codezone id/i.test(q);
  const role = /\brole\b|am i (an? )?admin|account type/i.test(q);
  const all = /my (profile|account|details|info)/i.test(q);
  if (!(field || name || email || id || role || all)) return null;

  if (name) return { text: `Your name on CodeZone is ${user?.name || "not set"}. You log in with your email address, not a username.`, tab: "profile" };
  if (role) return { text: `Your account type is ${user?.role === "ADMIN" ? "Admin" : "User"}.` };

  try {
    const { data } = await api.get("/account");
    const profile = data.profile || {};
    if (email) return { text: `Your email is ${data.email}.`, tab: "profile" };
    if (id) return { text: `Your CodeZone ID is ${data.id}.`, tab: "profile" };
    if (all) {
      const filled = PROFILE_FIELDS.filter(([key]) => profile[key]).map(([key, , label]) => `${label}: ${profile[key]}`);
      return { text: [`Name: ${user?.name}`, `Email: ${data.email}`, `CodeZone ID: ${data.id}`, ...filled].join("\n"), tab: "profile" };
    }
    const [key, , label] = field;
    return { text: profile[key] ? `${label}: ${profile[key]}` : `You haven't added your ${label} yet. You can add it in Profile Settings.`, tab: "profile" };
  } catch {
    return { text: "I could not load your profile just now.", tab: "profile" };
  }
}

/** Streak, languages, problem counts and other common questions. */
function generalAnswer(q, { dashData, problems }) {
  if (/streak|active days/i.test(q)) {
    const days = new Set((dashData.submissions || []).map((s) => new Date(s.submittedAt).toDateString()));
    const day = new Date();
    if (!days.has(day.toDateString())) day.setDate(day.getDate() - 1);
    let streak = 0;
    for (; days.has(day.toDateString()); day.setDate(day.getDate() - 1)) streak += 1;
    return { text: `Your current streak is ${streak} day(s). You have been active on ${days.size} day(s) in total.`, tab: "analytics" };
  }
  if (/(my|which).*language.*(use|used)|language.*i use/i.test(q)) {
    const used = Object.entries(dashData.runtimeCounts || {}).filter(([, n]) => n > 0).map(([name, n]) => `${name}: ${n} runs`);
    return { text: used.length ? used.join("\n") : "You have not run any code yet.", tab: "analytics" };
  }
  if (/how many (problems|questions)|total (problems|questions)/i.test(q) && !/solved|\bi\b/i.test(q)) {
    const count = (level) => problems.filter((p) => p.difficulty === level).length;
    return { text: `There are ${problems.length} problems: ${count("EASY")} easy, ${count("MEDIUM")} medium and ${count("HARD")} hard.`, tab: "problems" };
  }
  if (/what is (codezone|this (web ?site|site|app|platform))|about (codezone|this (web ?site|site))/i.test(q)) {
    return { text: "CodeZone is a coding practice platform with problems, contests, assessments, leaderboards and certificates." };
  }
  if (/log ?out|sign ?out/i.test(q)) return { text: "Use the red Logout button in the top bar." };
  if (/thank|\bbye\b/i.test(q)) return { text: "You're welcome. Happy coding!" };
  return null;
}

/** Returns { text, tab?, problemId? } for one question. */
export async function answer(question, { user, dashData, problems }) {
  const q = question.trim();
  const solved = new Set(dashData.solvedProblemIds || []);
  const subs = dashData.submissions || [];
  const how = /\bhow (do|can|to)\b/i.test(q);

  if (/^(hi|hii+|hello|hey|namaste)\b/i.test(q)) {
    return { text: `Hello ${user?.name?.split(" ")[0] || "coder"}! Ask me about your progress, contests, certificates or how to use CodeZone.` };
  }

  if (!how) {
    const direct = (await accountAnswer(q, user)) || generalAnswer(q, { dashData, problems });
    if (direct) return direct;
  }

  if (/contest|competition/i.test(q)) {
    try {
      const { data } = await api.get("/competitions");
      const open = (data.competitions || [])
        .map((c) => ({ ...c, state: liveStatus(c, data.serverNowMs) }))
        .filter((c) => c.state !== "COMPLETED")
        .sort((a, b) => a.scheduledStartMs - b.scheduledStartMs);
      return {
        text: open.length
          ? open.slice(0, 5).map((c) => `• ${c.name} (${c.state === "LIVE" ? "live now" : formatDateTime(c.scheduledStartMs)})`).join("\n")
          : "There are no live or upcoming contests right now.",
        tab: "competitions",
      };
    } catch {
      return { text: "I could not load the contests just now.", tab: "competitions" };
    }
  }

  if (/certificat|milestone|badge/i.test(q)) {
    try {
      const { data } = await api.get("/certifications");
      const earned = data.certificates.map((c) => c.title);
      const next = data.milestones.find((m) => !m.language && m.done < m.required);
      return {
        text: `${earned.length ? `You have earned: ${earned.join(", ")}.` : "You have no certificates yet."}`
          + (next ? `\nNext: ${next.title}, ${next.required - next.done} more problems to go.` : ""),
        tab: "certifications",
      };
    } catch {
      return { text: "I could not load your certificates just now.", tab: "certifications" };
    }
  }

  const help = HELP.find((h) => h.words.test(q));
  if (help && (how || !/\bmy\b/i.test(q))) return { text: help.text, tab: help.tab };

  if (/recommend|suggest|what.*(solve|next|practi[sc]e)|random/i.test(q)) {
    const order = { EASY: 1, MEDIUM: 2, HARD: 3 };
    const next = problems.filter((p) => !solved.has(p.id)).sort((a, b) => order[a.difficulty] - order[b.difficulty])[0];
    return next
      ? { text: `Try “${next.title}” (${next.difficulty.toLowerCase()}).`, problemId: next.id }
      : { text: "You have solved every problem available. Great work!", tab: "problems" };
  }

  if (/submission|recent|last attempt|update|activity/i.test(q)) {
    const recent = [...subs].sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt)).slice(0, 5);
    return {
      text: recent.length
        ? recent.map((s) => `• ${s.problemTitle}: ${String(s.status).replace(/_/g, " ").toLowerCase()} (${formatDateTime(new Date(s.submittedAt).getTime())})`).join("\n")
        : "You have not submitted anything yet.",
      tab: "submissions",
    };
  }

  if (/rank|leaderboard|position|top coder/i.test(q)) {
    const top = (dashData.leaderboard || []).slice(0, 3).map((r, i) => `${i + 1}. ${r.name} (${r.points} points)`).join("\n");
    return { text: `Your rank is ${dashData.rank} with ${dashData.totalPoints} points.${top ? `\n\nTop coders:\n${top}` : ""}`, tab: "leaderboard" };
  }

  if (/progress|solved|stat|point|acceptance|performance|how am i/i.test(q)) {
    const accepted = subs.filter((s) => s.status === "ACCEPTED").length;
    const rate = subs.length ? Math.round((accepted / subs.length) * 100) : 0;
    return {
      text: `You have solved ${solved.size} of ${problems.length} problems and earned ${dashData.totalPoints} points.\n`
        + `Submissions: ${subs.length}, acceptance rate: ${rate}%.`,
      tab: "analytics",
    };
  }

  // A topic or a problem name, for example "array problems" or "two sum"
  const words = q.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/)
    .filter((w) => w.length > 2 && !["problem", "problems", "show", "about", "the", "question", "questions"].includes(w));
  if (words.length) {
    const matches = problems.filter((p) => {
      const haystack = `${p.title} ${(p.topicTags || []).join(" ")}`.toLowerCase().replace(/_/g, " ");
      return words.every((w) => haystack.includes(w));
    });
    if (matches.length) {
      return {
        text: matches.slice(0, 6).map((p) => `• ${p.title}${solved.has(p.id) ? " (solved)" : ""}`).join("\n"),
        problemId: matches.length === 1 ? matches[0].id : undefined,
        tab: matches.length === 1 ? undefined : "problems",
      };
    }
  }

  if (help) return { text: help.text, tab: help.tab };
  return { text: "I don't know that one yet. I can answer questions about your profile, progress, streak, submissions, rank, problems, contests, certificates and settings." };
}
