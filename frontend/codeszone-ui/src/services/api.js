import axios from "axios";

const api = axios.create({
  baseURL: "http://localhost:8080/api",
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config) => {
  // Exam pages opened from the emailed link use their own token, kept only in this tab, so a normal login is never replaced.
  const examToken = sessionStorage.getItem("examToken");
  const token = config.url?.startsWith("/exams") && examToken ? examToken : localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;