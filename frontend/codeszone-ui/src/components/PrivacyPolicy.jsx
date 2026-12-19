import React from "react";
import "./PrivacyPolicy.css";

// Draft text based on what the app does. Update it whenever the app starts collecting or sharing something new.
const SECTIONS = [
  ["What we store", [
    "Your name, email address and a protected (hashed) form of your password.",
    "Profile details you choose to add, such as location, links, education, skills and phone number.",
    "Your code submissions and their results, points and certificates.",
    "Details you give when joining contests or assessments, your results, and exam rule warnings.",
  ]],
  ["Why we use it", [
    "To sign you in and run your account.",
    "To judge your code and show your progress.",
    "To run contests, assessments, leaderboards and certificates, and to send account emails.",
  ]],
  ["Who can see it", [
    "Other logged-in users can see your name and ranking figures on leaderboards.",
    "At present, data sent to a logged-in user's browser also includes other users' email addresses and account roles.",
    "A logged-in user who has a certificate ID can see the name and achievement on that certificate.",
    "Administrators, and organizers of assessments you take part in, may see information needed to manage them.",
  ]],
  ["Camera during contests", [
    "Contest exams ask for your camera to check that a face is in view.",
    "This check runs inside your browser. The contest camera picture is not recorded or uploaded.",
  ]],
  ["Your browser and outside services", [
    "Your browser keeps your login token and preferences, such as theme and assistant position.",
    "If you sign in with Google, Google verifies your identity.",
    "Some tools, such as the contest face check, are downloaded from outside providers, who receive normal connection details such as your IP address.",
  ]],
  ["Your choices", [
    "You can edit your details and change your password in Profile Settings.",
    "Delete Account switches your account off. Your records stay in the database.",
    "To ask for your data to be corrected or erased, contact the site administrator.",
  ]],
];

export default function PrivacyPolicy() {
  return (
    <div className="cz-glass-panel cz-pp">
      <h2>Privacy Policy</h2>
      <p>How CodeZone handles your information.</p>
      {SECTIONS.map(([title, points]) => (
        <section key={title}>
          <h3>{title}</h3>
          <ul>{points.map((point) => <li key={point}>{point}</li>)}</ul>
        </section>
      ))}
    </div>
  );
}
