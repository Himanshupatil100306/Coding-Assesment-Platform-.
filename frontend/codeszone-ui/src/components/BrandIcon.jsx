import React from "react";

// The CodeZone "</>" icon. Change it here and it changes everywhere.
export default function BrandIcon({ size = 34 }) {
  return (
    <span
      aria-hidden="true"
      style={{
        display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none",
        width: `${size}px`, height: `${size}px`, borderRadius: "10px",
        background: "linear-gradient(135deg, #0284c7, #4f46e5)", color: "#ffffff",
        fontFamily: "monospace", fontSize: `${Math.round(size * 0.42)}px`, fontWeight: 800,
        lineHeight: 1, letterSpacing: "-1px", direction: "ltr"
      }}
    >
      {"</>"}
    </span>
  );
}
