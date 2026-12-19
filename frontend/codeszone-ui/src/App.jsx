import React from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar";
import LanguageSwitcher from "./components/LanguageSwitcher";
import Home from "./pages/Home";
import Problems from "./pages/Problems";
import ProblemDetails from "./pages/ProblemDetails";
import Login from "./pages/Login";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Landing from "./pages/Landing";
import Register from "./pages/Register";
import AdminDashboard from "./pages/AdminDashboard";
import CompetitionRoom from "./pages/CompetitionRoom";
import CertificatePage from "./pages/CertificatePage";
import VerifyCertificate from "./pages/VerifyCertificate";
import JoinAssessment from "./pages/JoinAssessment";
import ExamRoom from "./pages/ExamRoom";
import ExamSubmitted from "./pages/ExamSubmitted";

function ProtectedRoute({ children, adminOnly = false, requireToken = false, allowExamToken = false }) {
  // a candidate who joined from the emailed link has no account session, only this tab's exam token
  if (allowExamToken && sessionStorage.getItem("examToken")) return children;
  const userStr = localStorage.getItem("user");
  const user = userStr ? JSON.parse(userStr) : null;

  if (!user || (requireToken && !localStorage.getItem("token"))) {
    return <Navigate to="/login" replace />;
  }
  if (adminOnly && user.role !== "ADMIN") {
    return <Navigate to="/problems" replace />;
  }
  return children;
}

function AppContent() {
  const location = useLocation();
  // Hide the top dark Navbar on the login screen so the sliding card fills the screen cleanly
  // Regular users also don't get the top Navbar on their dashboard (/home) - the dashboard has its own sidebar and Logout. Admin is unchanged.
  let currentUser = null;
  try {
    const userStr = localStorage.getItem("user");
    currentUser = userStr ? JSON.parse(userStr) : null;
  } catch {
    currentUser = null;
  }
  // Same for the problem-solving page (/problems/:id), which has its own "Back to Dashboard" button.
  const inAssessments = location.pathname === "/assessments" || location.pathname.startsWith("/assessments/");
  const hideNavbarForUserDashboard =
    (location.pathname === "/home" || inAssessments || location.pathname.startsWith("/problems/")) && currentUser?.role === "USER";
  // The Admin Panel and the dashboard (/home) have their own sidebar/top bar, so admins don't get the top Navbar there either.
  const hideNavbarForAdminPanel =
    (location.pathname === "/admin" || location.pathname === "/home" || inAssessments) && currentUser?.role === "ADMIN";
  // The competition room, the certificate pages and the public verification page have their own layout, so no top Navbar.
  const hideNavbar =
    ["/", "/login", "/register", "/admin-login", "/forgot-password"].includes(location.pathname) ||
    location.pathname.startsWith("/reset-password/") ||
    hideNavbarForUserDashboard ||
    hideNavbarForAdminPanel ||
    location.pathname.startsWith("/competitions/") ||
    location.pathname.startsWith("/certificate/") ||
    location.pathname === "/join" ||
    location.pathname.startsWith("/exam/") ||
    location.pathname.startsWith("/verify/");

  return (
    <>
      {!hideNavbar && <Navbar />}
      <LanguageSwitcher />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password/:token" element={<ResetPassword />} />
        <Route path="/admin-login" element={<Login initialAdmin={true} />} />
        <Route path="/home" element={<Home />} />
        <Route path="/register" element={<Register />} />
        <Route
          path="/assessments/*"
          element={
            <ProtectedRoute requireToken>
              <Home />
            </ProtectedRoute>
          }
        />
        <Route
          path="/problems"
          element={
            <ProtectedRoute>
              <Problems />
            </ProtectedRoute>
          }
        />
        <Route
          path="/problems/:id"
          element={
            <ProtectedRoute>
              <ProblemDetails />
            </ProtectedRoute>
          }
        />
        <Route
          path="/competitions/:id"
          element={
            <ProtectedRoute>
              <CompetitionRoom />
            </ProtectedRoute>
          }
        />
        <Route
          path="/certificate/:competitionId"
          element={
            <ProtectedRoute>
              <CertificatePage />
            </ProtectedRoute>
          }
        />
        {/* public: opened by scanning the QR code on a certificate, no login needed */}
        <Route path="/verify/:code" element={<VerifyCertificate />} />
        {/* invitation link from email; the candidate is let in by the link itself, no login needed */}
        <Route path="/join" element={<JoinAssessment />} />
        <Route
          path="/exam/:attemptId/submitted"
          element={
            <ProtectedRoute requireToken allowExamToken>
              <ExamSubmitted />
            </ProtectedRoute>
          }
        />
        <Route
          path="/exam/:attemptId"
          element={
            <ProtectedRoute requireToken allowExamToken>
              <ExamRoom />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute adminOnly={true}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
      </Routes>
    </>
  );
}

export default function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  );
}