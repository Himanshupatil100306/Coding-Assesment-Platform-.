import React, { useEffect, useRef, useState } from "react";

// Live face tracking during a contest. It only shows warnings: nothing is recorded,
// uploaded or sent to the server. Face detection runs inside this browser (MediaPipe).
// It checks that A face is in view; it does not check WHOSE face it is.

const MEDIAPIPE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

const CHECK_EVERY_MS = 300;
const GRACE_MS = 2000; // the face must be out of range this long before the warning appears
const MIN_VISIBLE = 0.8; // at least 80% of the face box must be inside the picture

function isInRange(detection, video) {
  const box = detection.boundingBox;
  if (!box || !box.width || !box.height) return false;
  const w = Math.max(0, Math.min(box.originX + box.width, video.videoWidth) - Math.max(box.originX, 0));
  const h = Math.max(0, Math.min(box.originY + box.height, video.videoHeight) - Math.max(box.originY, 0));
  return (w * h) / (box.width * box.height) >= MIN_VISIBLE;
}

// `streamRef` holds the camera that was already turned on on the "Ready to start?" page. Using it means the
// browser is not asked for the camera again once the exam runs (that could move focus or leave full screen,
// which the exam guard would count as a violation). Without it, the camera is requested here.
export default function FaceCamera({ streamRef }) {
  const videoRef = useRef(null);
  const [state, setState] = useState("loading"); // loading | ok | out | error
  const [error, setError] = useState("");
  const [warningCount, setWarningCount] = useState(0);
  const [attempt, setAttempt] = useState(0); // "Try again" restarts the camera

  useEffect(() => {
    let cancelled = false;
    let stream = null;
    let owned = false; // true only for a camera this component opened itself (a shared one is stopped by its owner)
    let detector = null;
    let timer = null;
    let missingSince = null;
    let warned = false;

    const stop = () => {
      clearInterval(timer);
      if (owned) stream?.getTracks().forEach((track) => track.stop());
      detector?.close();
      detector = null;
    };

    const fail = (message) => {
      stop();
      if (cancelled) return;
      setError(message);
      setState("error");
    };

    const check = () => {
      const video = videoRef.current;
      const track = stream.getVideoTracks()[0];
      if (!track || track.readyState === "ended") {
        fail("The camera was turned off or disconnected.");
        return;
      }

      let inRange = false;
      if (!track.muted) {
        if (!video || video.readyState < 2) return;
        try {
          const { detections } = detector.detectForVideo(video, performance.now());
          inRange = detections.some((d) => isInRange(d, video));
        } catch {
          fail("Face tracking stopped working.");
          return;
        }
      }

      if (inRange) {
        missingSince = null;
        warned = false;
        setState("ok");
        return;
      }
      missingSince ??= Date.now();
      if (!warned && Date.now() - missingSince >= GRACE_MS) {
        warned = true;
        setWarningCount((count) => count + 1);
        setState("out");
      }
    };

    const start = async () => {
      const shared = streamRef?.current;
      if (shared && shared.getVideoTracks().some((track) => track.readyState === "live")) {
        stream = shared; // already allowed on the start page: no new camera request during the exam
      } else {
        if (!navigator.mediaDevices?.getUserMedia) {
          fail("The camera needs HTTPS or localhost, and a browser that supports it.");
          return;
        }
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { width: 640, height: 480, facingMode: "user" },
            audio: false
          });
          owned = true;
        } catch {
          fail("Camera not available. Allow camera access and check that no other app is using it.");
          return;
        }
      }
      if (cancelled) {
        stop();
        return;
      }
      try {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const { FaceDetector, FilesetResolver } = await import(/* @vite-ignore */ `${MEDIAPIPE}/vision_bundle.mjs`);
        const vision = await FilesetResolver.forVisionTasks(`${MEDIAPIPE}/wasm`);
        detector = await FaceDetector.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL },
          runningMode: "VIDEO"
        });
      } catch {
        fail("Face tracking could not load. Check your internet connection.");
        return;
      }
      if (cancelled) {
        stop();
        return;
      }
      timer = setInterval(check, CHECK_EVERY_MS);
    };

    start();

    // The camera is switched off as soon as the exam ends or the page is closed.
    return () => {
      cancelled = true;
      stop();
    };
  }, [attempt]);

  const retry = () => {
    setError("");
    setState("loading");
    setAttempt((x) => x + 1);
  };

  const alert = state === "out" || state === "error";
  const color = alert ? "#ef4444" : state === "ok" ? "#22c55e" : "#64748b";
  const label = {
    loading: "Starting camera...",
    ok: "● Face detected",
    out: "⚠ Face out of range",
    error: "⚠ Camera problem"
  }[state];

  return (
    <>
      {alert && (
        <div
          role="alert"
          style={{
            position: "fixed", top: "70px", left: "50%", transform: "translateX(-50%)", zIndex: 10000,
            width: "min(90vw, 480px)", background: "#7f1d1d", color: "#fff", border: "2px solid #ef4444",
            borderRadius: "10px", padding: "12px 16px", textAlign: "center", fontWeight: 700,
            pointerEvents: "none"
          }}
        >
          ⚠ Warning: {state === "out" ? "You are out of camera range. Keep your full face in front of the camera." : error}
        </div>
      )}

      <div
        style={{
          position: "fixed", right: "16px", bottom: "16px", zIndex: 10000, width: "180px",
          background: "#0f172a", border: `2px solid ${color}`, borderRadius: "10px", overflow: "hidden",
          color: "#e2e8f0", fontSize: "12px"
        }}
      >
        <video
          ref={videoRef}
          muted
          playsInline
          style={{ display: "block", width: "100%", aspectRatio: "4 / 3", objectFit: "cover", transform: "scaleX(-1)", background: "#000" }}
        />
        <div style={{ padding: "6px 8px" }}>
          <div style={{ color, fontWeight: 700 }}>{label}</div>
          <div style={{ color: "#94a3b8" }}>Camera warnings: {warningCount}</div>
          {state === "error" && (
            <button
              type="button"
              onClick={retry}
              style={{ marginTop: "6px", background: "#2563eb", color: "#fff", border: "none", borderRadius: "6px", padding: "4px 10px", cursor: "pointer" }}
            >
              Try again
            </button>
          )}
        </div>
      </div>
    </>
  );
}
