import { useEffect, useRef } from "react";

// Exam mode helpers.
//
// IMPORTANT: a web page can NOT block someone from switching tabs or windows - browsers never allow that.
// What a page CAN do is find out when it happens (the tab becomes hidden, the window loses focus, full screen
// is left). The exam reports each of those events to the server, which counts them and disqualifies the
// participant after too many. That is the same method online exam platforms use.

let ignoreUntil = 0;

/** Call right before WE change full screen on purpose (leaving the exam), so it is not counted as a violation. */
export function ignoreExamEvents(ms = 2000) {
  ignoreUntil = Date.now() + ms;
}

export function fullscreenSupported() {
  return typeof document !== "undefined" && Boolean(document.documentElement.requestFullscreen);
}

export async function enterFullscreen() {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    }
    return true;
  } catch {
    return false;
  }
}

export async function leaveFullscreen() {
  try {
    if (document.fullscreenElement) {
      ignoreExamEvents();
      await document.exitFullscreen();
    }
  } catch {
    // already out of full screen
  }
}

/**
 * While `active`, calls onViolation(type) when the participant leaves the exam page:
 *   TAB_SWITCH       the tab was hidden (another tab, minimised window)
 *   WINDOW_BLUR      the window lost focus (Alt+Tab, another app, another monitor)
 *   FULLSCREEN_EXIT  full screen was left (only when fullscreenRequired)
 * One switch usually fires several of these events at once, so events within 2 seconds count once.
 */
export default function useExamGuard({ active, fullscreenRequired, onViolation }) {
  const lastRef = useRef(0);
  const callbackRef = useRef(onViolation);

  useEffect(() => {
    callbackRef.current = onViolation;
  }, [onViolation]);

  useEffect(() => {
    if (!active) return undefined;

    const fire = (type) => {
      const now = Date.now();
      if (now < ignoreUntil || now - lastRef.current < 2000) return;
      lastRef.current = now;
      callbackRef.current?.(type);
    };

    const onVisibility = () => {
      if (document.hidden) fire("TAB_SWITCH");
    };
    const onBlur = () => fire("WINDOW_BLUR");
    const onFullscreen = () => {
      if (fullscreenRequired && !document.fullscreenElement) fire("FULLSCREEN_EXIT");
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [active, fullscreenRequired]);
}
