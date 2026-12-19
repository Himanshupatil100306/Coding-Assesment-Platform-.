import React, { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";

// Shown on the "Ready to start?" page. The participant turns the camera on here, so the browser's
// permission question appears BEFORE the exam (not in the middle of it) and they can see themselves.
// Nothing is recorded or uploaded.
//
// When a `streamRef` is given, the camera that was turned on is stored there and is NOT stopped when this
// step disappears: the exam's face tracking (FaceCamera) takes over the same camera, so the browser is never
// asked for the camera a second time while the exam runs (that can leave full screen or move focus, and
// the exam would count it as a violation). The owner of `streamRef` stops the camera when the exam is over.

function messageFor(err) {
  switch (err?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "Camera access was blocked. Click the camera icon in the address bar, choose Allow, then try again.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "No camera was found on this device.";
    case "NotReadableError":
    case "AbortError":
      return "The camera is being used by another app. Close it and try again.";
    default:
      return "The camera could not be turned on. Try again.";
  }
}

export default function CameraCheck({ onReadyChange, streamRef }) {
  const videoRef = useRef(null);
  const ownRef = useRef(null); // the camera this step turned on
  const aliveRef = useRef(true);
  const [state, setState] = useState("off"); // off | asking | on | error
  const [error, setError] = useState("");

  const release = () => {
    ownRef.current?.getTracks().forEach((track) => track.stop());
    if (streamRef && streamRef.current === ownRef.current) streamRef.current = null;
    ownRef.current = null;
  };

  // tell the page whether the camera is on (the Start button waits for it)
  useEffect(() => {
    onReadyChange?.(state === "on");
  }, [state, onReadyChange]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      if (!streamRef) release(); // with a streamRef the camera is handed over to the exam instead
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the video element only exists once the camera is on
  useEffect(() => {
    if (state === "on" && videoRef.current && ownRef.current) {
      videoRef.current.srcObject = ownRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [state]);

  const turnOn = async () => {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This browser cannot use the camera here. Use a current browser on https:// or localhost.");
      setState("error");
      return;
    }
    setState("asking");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
        audio: false
      });
      if (!aliveRef.current) {
        stream.getTracks().forEach((track) => track.stop()); // the page was left while the question was open
        return;
      }
      release(); // an older camera of this step (for example after "Try again")
      ownRef.current = stream;
      if (streamRef) streamRef.current = stream;
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        if (ownRef.current === stream) release();
        if (aliveRef.current) {
          setError("The camera was turned off or disconnected.");
          setState("error");
        }
      });
      setState("on");
    } catch (err) {
      if (!aliveRef.current) return;
      setError(messageFor(err));
      setState("error");
    }
  };

  return (
    <div style={{ margin: "0 auto 18px", maxWidth: "340px", textAlign: "center" }}>
      {state === "on" ? (
        <>
          <video
            ref={videoRef}
            muted
            playsInline
            style={{
              display: "block", width: "100%", aspectRatio: "4 / 3", objectFit: "cover", transform: "scaleX(-1)",
              borderRadius: "12px", background: "#000", border: "2px solid #22c55e"
            }}
          />
          <div style={{ color: "#16a34a", fontWeight: 700, marginTop: "8px", fontSize: "14px" }}>● Camera is on</div>
          <div style={{ fontSize: "12px", opacity: 0.8, marginTop: "2px" }}>Keep your face in the picture during the exam.</div>
        </>
      ) : (
        <>
          <button type="button" className="cz-comp-btn" disabled={state === "asking"} onClick={turnOn}>
            <Camera size={15} style={{ verticalAlign: "-3px", marginRight: "6px" }} />
            {state === "asking" ? "Waiting for permission..." : state === "error" ? "Try again" : "Turn on camera"}
          </button>
          {!error && (
            <div style={{ fontSize: "12px", opacity: 0.8, marginTop: "8px" }}>
              The camera is needed to start. Your face is checked inside your browser to warn you if you leave the picture. Nothing is recorded or sent.
            </div>
          )}
        </>
      )}
      {error && (
        <div role="alert" style={{ color: "#dc2626", fontWeight: 700, fontSize: "13px", marginTop: "10px" }}>
          ❌ {error}
        </div>
      )}
    </div>
  );
}
