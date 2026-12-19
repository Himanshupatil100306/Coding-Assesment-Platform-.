import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  Award, BarChart3, Bell, BookOpen, ChevronDown, ClipboardList, Code2, Flame, Globe, Lightbulb, Medal,
  QrCode, ShieldCheck, Target, Timer, Trophy, Users, Zap, Lock, Languages, Send, ArrowRight
} from "lucide-react";
import "./LandingMore.css";

const STATS = [
  [Code2, "6", "Languages supported"],
  [Trophy, "Live", "Timed contests"],
  [Award, "5+", "Certification levels"],
  [ClipboardList, "100%", "Online assessments"],
  [Globe, "Multi", "Language interface"]
];

const GROUPS = [
  {
    title: "Practice",
    sub: "Build skill one problem at a time",
    items: [
      [Code2, "Problem bank", "Easy, medium and hard problems with topic tags, search and filters."],
      [Zap, "Run and Submit", "Run against sample cases, then submit against hidden test cases."],
      [Lightbulb, "Hints and editorials", "Stuck? Open step-by-step hints and a full editorial."],
      [Send, "Submission history", "Every attempt saved with language, verdict and run time."],
      [Target, "Daily challenge", "A recommended unsolved problem, easiest first."],
      [Flame, "Streaks and activity", "A calendar of your coding days and your longest streak."]
    ]
  },
  {
    title: "Compete",
    sub: "Test yourself against others",
    items: [
      [Trophy, "Timed contests", "Join live or upcoming contests with a personal countdown."],
      [Medal, "Leaderboards", "Daily, weekly, monthly and all-time rankings plus a global contest ranking."],
      [ShieldCheck, "Fair play checks", "Tab switches and leaving full screen are tracked during contests."],
      [Users, "Live results", "Scores, winners and participants update as the contest runs."]
    ]
  },
  {
    title: "Get certified",
    sub: "Proof of what you can do",
    items: [
      [Award, "Milestone certificates", "Bronze to Diamond Coder by solving unique problems."],
      [Languages, "Language certificates", "Earn a certificate for each language you code in."],
      [Trophy, "Contest certificates", "Pass a contest and download your certificate."],
      [QrCode, "QR verification", "Anyone can scan the code to confirm it is genuine."]
    ]
  },
  {
    title: "Assess and manage",
    sub: "For organizers and admins",
    items: [
      [ClipboardList, "Assessments", "Create exams with a question bank and invite candidates by email."],
      [Timer, "Timed exam room", "Secure exam attempts with automatic submission."],
      [BarChart3, "Results and analytics", "Scores, averages and progress charts for every attempt."],
      [Users, "Organizer approval", "Verified organizers are reviewed before they can host assessments."],
      [Bell, "Admin panel", "Manage problems, users, contests and certificates in one place."],
      [Lock, "Secure by design", "Hidden test cases never leave the server."]
    ]
  }
];

const ROADMAP = [
  ["Sign up", "Create a free account in a minute."],
  ["Solve problems", "Practice in Java, Python, C++, JavaScript, C# or Rust."],
  ["Climb the ranks", "Earn points and move up the leaderboard."],
  ["Join contests", "Compete live against other coders."],
  ["Earn certificates", "Reach milestones and download proof."]
];

const FAQ = [
  ["Is CodeZone free?", "Yes. You can sign up, practice problems and earn milestone certificates for free."],
  ["Which languages can I use?", "Java, Python, C++, JavaScript, C# and Rust."],
  ["How do certificates work?", "Solve unique problems to reach Bronze, Silver, Gold, Platinum and Diamond, or pass a contest. Each certificate has a QR code anyone can scan to verify it."],
  ["Can I host my own exam?", "Yes. Apply as an organizer, and once approved you can create assessments and invite candidates by email."],
  ["Are the hidden test cases safe?", "Yes. They stay on the server and are only used for judging."]
];

const TICKER = ["Problem bank", "Run and Submit", "Hints", "Editorials", "Timed contests", "Leaderboards", "Milestone certificates",
  "Language certificates", "QR verification", "Assessments", "Question bank", "Email invitations", "Analytics", "Streaks", "Admin panel"];

const SNIPPETS = [
  ["Java", "int[] ans = twoSum(nums, 9);\nSystem.out.println(ans[0]);"],
  ["Python", "ans = two_sum(nums, 9)\nprint(ans[0])"],
  ["C++", "auto ans = twoSum(nums, 9);\ncout << ans[0] << endl;"],
  ["JavaScript", "const ans = twoSum(nums, 9);\nconsole.log(ans[0]);"],
  ["C#", "var ans = TwoSum(nums, 9);\nConsole.WriteLine(ans[0]);"],
  ["Rust", "let ans = two_sum(&nums, 9);\nprintln!(\"{}\", ans[0]);"]
];

/** Moving strip of everything the website can do. */
function Ticker() {
  return (
    <div className="lm-ticker" aria-hidden="true">
      <div className="lm-ticker-track">
        {[0, 1].map((half) => TICKER.map((name) => <span key={`${half}-${name}`}><Zap size={13} /> {name}</span>))}
      </div>
    </div>
  );
}

/** A picture of the dashboard (example numbers, not real data). */
function DashboardPreview() {
  const tiles = [["Solved", "42"], ["Submissions", "118"], ["Points", "84"], ["Rank", "#7"]];
  const rows = [["Two Sum", "Java", "Accepted"], ["Valid Parentheses", "Python", "Accepted"], ["Binary Search", "C++", "Wrong answer"], ["Climbing Stairs", "Rust", "Accepted"]];
  return (
    <div className="lm-dash" data-reveal="up" aria-hidden="true">
      <div className="lm-dash-side">
        {["Overview", "Problems", "Contests", "Assessments", "Submissions", "Leaderboard", "Certifications", "Analytics"].map((name, i) => (
          <span key={name} className={i === 0 ? "on" : ""}>{name}</span>
        ))}
      </div>
      <div className="lm-dash-main">
        <div className="lm-dash-tiles">
          {tiles.map(([label, value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}
        </div>
        <div className="lm-dash-cols">
          <div>
            <h4>Problems by difficulty</h4>
            {[["Easy", "85%"], ["Medium", "45%"], ["Hard", "15%"]].map(([name, width]) => (
              <div className="lm-board-row lm-lang" key={name}><span>{name}</span><i><u style={{ width }} /></i></div>
            ))}
          </div>
          <div>
            <h4>Recent submissions</h4>
            {rows.map(([name, lang, verdict]) => (
              <div className="lm-sub" key={name}><span>{name} <small>{lang}</small></span><em className={verdict === "Accepted" ? "ok" : "bad"}>{verdict}</em></div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Link columns above the footer. */
export function LandingFooterLinks({ loggedIn }) {
  const columns = [
    ["Practice", ["Problem bank", "Run and Submit", "Hints and editorials", "Submission history"]],
    ["Compete", ["Timed contests", "Leaderboards", "Global ranking", "Fair play checks"]],
    ["Certify", ["Milestone certificates", "Language certificates", "Contest certificates", "QR verification"]],
    ["Assess", ["Create assessments", "Question bank", "Email invitations", "Results and analytics"]]
  ];
  return (
    <section className="lm-footer" aria-label="Site map">
      <div className="lm-footer-brand">
        <strong>CodeZone</strong>
        <p>Practice, compete, get certified and run assessments in one place.</p>
        <div className="lm-actions">
          <Link to={loggedIn ? "/home" : "/register"} className="lp-btn lp-btn-primary">{loggedIn ? "Open dashboard" : "Get started"}</Link>
          {!loggedIn && <Link to="/login" className="lp-btn lp-btn-ghost">Login</Link>}
        </div>
      </div>
      {columns.map(([title, links]) => (
        <div key={title}>
          <h4>{title}</h4>
          <ul>{links.map((name) => <li key={name}>{name}</li>)}</ul>
        </div>
      ))}
    </section>
  );
}

export default function LandingMore({ loggedIn }) {
  const [open, setOpen] = useState(0);
  const cta = loggedIn ? "/home" : "/register";

  return (
    <>
      <Ticker />
      <section className="lm-stats" aria-label="Highlights">
        {STATS.map(([Icon, value, label]) => (
          <div key={label}>
            <Icon size={20} aria-hidden="true" />
            <strong>{value}</strong>
            <span>{label}</span>
          </div>
        ))}
      </section>

      <section className="lp-section">
        <h2 className="lp-section-title" data-reveal="up">Everything in one place</h2>
        <p className="lm-lead" data-reveal="up">Practice, compete, get certified and run assessments without leaving CodeZone.</p>
        {GROUPS.map((group) => (
          <div className="lm-group" key={group.title}>
            <div className="lm-group-head" data-reveal="up">
              <h3>{group.title}</h3>
              <p>{group.sub}</p>
            </div>
            <div className="lm-grid">
              {group.items.map(([Icon, title, desc], i) => (
                <div className="lp-card lm-card" key={title} data-reveal="up" style={{ "--delay": `${i * 0.06}s` }}>
                  <div className="lp-card-icon"><Icon size={22} /></div>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className="lp-section">
        <h2 className="lp-section-title" data-reveal="up">Code in your language</h2>
        <p className="lm-lead" data-reveal="up">Same problem, six languages. Pick the one you like.</p>
        <div className="lm-langs">
          {SNIPPETS.map(([name, code], i) => (
            <div className="lp-card lm-code" key={name} data-reveal="up" style={{ "--delay": `${i * 0.06}s` }}>
              <div className="lm-code-head"><i /><i /><i /><b>{name}</b></div>
              <pre>{code}</pre>
            </div>
          ))}
        </div>
      </section>

      <section className="lp-section">
        <h2 className="lp-section-title" data-reveal="up">Your dashboard</h2>
        <p className="lm-lead" data-reveal="up">Progress, rankings, submissions and certificates, all on one screen.</p>
        <DashboardPreview />
      </section>

      <section className="lp-section">
        <h2 className="lp-section-title" data-reveal="up">Your journey</h2>
        <ol className="lm-road">
          {ROADMAP.map(([title, desc], i) => (
            <li key={title} data-reveal="up" style={{ "--delay": `${i * 0.08}s` }}>
              <span>{i + 1}</span>
              <h4>{title}</h4>
              <p>{desc}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="lp-section lm-rel">
        <div className="lm-side lm-side-left lm-mid" aria-hidden="true">
          <div className="lp-float lm-float">
            <div className="lm-float-title"><Lightbulb size={14} /> Stuck on a problem?</div>
            <small>Open step-by-step hints and a full editorial from the problem page.</small>
          </div>
          <div className="lp-float lm-float">
            <div className="lm-float-title"><Globe size={14} /> Your language</div>
            <small>Switch the website language any time from the corner of the page.</small>
          </div>
        </div>
        <div className="lm-side lm-side-right lm-mid" aria-hidden="true">
          <div className="lp-float lm-float">
            <div className="lm-float-title"><Users size={14} /> Hosting an exam?</div>
            <small>Apply as an organizer, get approved and invite candidates by email.</small>
          </div>
          <div className="lp-float lm-float">
            <div className="lm-float-title"><Medal size={14} /> Climb the ranks</div>
            <small>Daily, weekly, monthly and all-time leaderboards keep practice fun.</small>
          </div>
        </div>
        <h2 className="lp-section-title" data-reveal="up">Questions, answered</h2>
        <div className="lm-faq" data-reveal="up">
          {FAQ.map(([q, a], i) => (
            <div key={q} className={open === i ? "open" : ""}>
              <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
                {q} <ChevronDown size={18} aria-hidden="true" />
              </button>
              {open === i && <p>{a}</p>}
            </div>
          ))}
        </div>
        <p className="lm-more" data-reveal="up">
          <BookOpen size={16} aria-hidden="true" /> Ready to start?{" "}
          <Link to={cta}>{loggedIn ? "Open your dashboard" : "Create a free account"} <ArrowRight size={14} /></Link>
        </p>
      </section>
    </>
  );
}
