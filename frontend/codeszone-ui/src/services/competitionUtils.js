// Small helpers shared by the competition screens (user list, competition room, admin panel).

const pad = (n) => String(n).padStart(2, "0");

/** 125000 ms -> "02:05", 3725000 ms -> "01:02:05" */
export function formatCountdown(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Seconds since the start of the competition -> "12:05" */
export function formatElapsed(seconds) {
  return formatCountdown((seconds || 0) * 1000);
}

export function formatDateTime(ms) {
  if (!ms) return "-";
  return new Date(ms).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

export function formatClock(ms) {
  if (!ms) return "-";
  return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

/** Status from the times the server sent, so the screen flips at exactly 0:00 without waiting for the next refresh. */
export function liveStatus(c, nowMs) {
  if (c.startedAtMs == null) return "UPCOMING";
  return nowMs < c.endsAtMs ? "LIVE" : "COMPLETED";
}

/** Turns an API error into a text in the current language (falls back to the server's message). */
export function errorMessage(err, t) {
  const data = err?.response?.data;
  if (data?.error) {
    const key = `comp.err.${data.error}`;
    const text = t(key);
    if (text !== key) return text;
  }
  if (data?.message) return data.message;

  // No usable message from the server: say what actually happened.
  console.error("Contest request failed:", err?.config?.url, err?.response?.status, err);
  const status = err?.response?.status;
  if (status === 401 || status === 403) {
    return `Request rejected (HTTP ${status}). Log out and log in again. If it still fails, check admin access.`;
  }
  if (status) return `${t("comp.err.generic")} (HTTP ${status} - check the backend terminal)`;
  if (err?.request) return "Cannot reach the server. Check that the backend is running on port 8080.";
  return t("comp.err.generic");
}

/** ms -> value for <input type="datetime-local"> in the browser's own time zone */
export function toLocalInput(ms) {
  const d = new Date(ms);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}
