import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bot, Send, X } from "lucide-react";
import { answer, SUGGESTIONS } from "./chatAnswers";
import "./ChatBot.css";

const SIZE = 56; // the round button
const EDGE = 12;
const STORE = "cz-bot-position";

// keeps the button fully on screen
const clamp = ({ x, y }) => ({
  x: Math.min(Math.max(EDGE, x), window.innerWidth - SIZE - EDGE),
  y: Math.min(Math.max(EDGE, y), window.innerHeight - SIZE - EDGE),
});

function startPosition() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) return clamp(saved);
  } catch {
    // nothing saved or storage blocked: use the corner
  }
  // bottom right, above the language button
  return clamp({ x: window.innerWidth - SIZE - 22, y: window.innerHeight - SIZE - 82 });
}

export default function ChatBot({ user, dashData, problems, onOpenTab }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState([
    { from: "bot", text: "Hi! I'm the CodeZone assistant. What would you like to know?" },
  ]);
  const [pos, setPos] = useState(startPosition);
  const drag = useRef(null); // where the current drag started
  const moved = useRef(false); // a drag must not also count as a click
  const end = useRef(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages, open]);

  useEffect(() => {
    const onResize = () => setPos((p) => clamp(p));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Settings > Assistant > "Reset position" sends this event
  useEffect(() => {
    const reset = () => setPos(clamp({ x: window.innerWidth - SIZE - 22, y: window.innerHeight - SIZE - 82 }));
    window.addEventListener("cz-bot-reset", reset);
    return () => window.removeEventListener("cz-bot-reset", reset);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(pos));
    } catch {
      // the position is just not remembered
    }
  }, [pos]);

  // Drag by the round button, or by the title bar of the open chat (mouse and touch)
  const dragHandlers = {
    onPointerDown: (e) => {
      if (e.button !== 0 || e.target.closest("[data-nodrag]")) return;
      drag.current = { startX: e.clientX, startY: e.clientY, x: pos.x, y: pos.y };
      moved.current = false;
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e) => {
      const d = drag.current;
      if (!d) return;
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      if (!moved.current && Math.hypot(dx, dy) < 5) return; // a small shake is still a click
      moved.current = true;
      setPos(clamp({ x: d.x + dx, y: d.y + dy }));
    },
    onPointerUp: () => { drag.current = null; },
    onPointerCancel: () => { drag.current = null; },
  };

  const ask = async (question) => {
    if (!question.trim() || busy) return;
    setText("");
    setBusy(true);
    setMessages((list) => [...list, { from: "me", text: question }]);
    let reply;
    try {
      reply = await answer(question, { user, dashData, problems });
    } catch {
      reply = { text: "Something went wrong. Please try again." };
    }
    setMessages((list) => [...list, { from: "bot", ...reply }]);
    setBusy(false);
  };

  const go = (message) => {
    setOpen(false);
    if (message.problemId) navigate(`/problems/${message.problemId}`);
    else onOpenTab(message.tab);
  };

  // The chat opens towards the side of the screen that has more room
  const alignLeft = pos.x < window.innerWidth / 2;
  const below = pos.y < window.innerHeight / 2;
  const room = below ? window.innerHeight - pos.y - SIZE : pos.y;
  const windowStyle = {
    [alignLeft ? "left" : "right"]: 0,
    [below ? "top" : "bottom"]: SIZE + 10,
    height: Math.min(500, room - 20),
  };

  return (
    <div className="cz-bot" style={{ left: pos.x, top: pos.y }}>
      {open && (
        <div className="cz-bot-window" style={windowStyle} role="dialog" aria-label="CodeZone assistant">
          <header {...dragHandlers}>
            <strong><Bot size={18} aria-hidden="true" /> CodeZone Assistant</strong>
            <button type="button" data-nodrag onClick={() => setOpen(false)} aria-label="Close chat"><X size={18} /></button>
          </header>

          <div className="cz-bot-messages" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={`cz-bot-msg ${m.from}`}>
                {m.text}
                {(m.tab || m.problemId) && (
                  <button type="button" onClick={() => go(m)}>{m.problemId ? "Open problem" : "Take me there"} →</button>
                )}
              </div>
            ))}
            {busy && <div className="cz-bot-msg bot">Checking…</div>}
            <div ref={end} />
          </div>

          <div className="cz-bot-chips">
            {SUGGESTIONS.map((s) => <button type="button" key={s} onClick={() => ask(s)}>{s}</button>)}
          </div>

          <form onSubmit={(e) => { e.preventDefault(); ask(text); }}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask a question…" aria-label="Your question" maxLength={200} />
            <button type="submit" disabled={busy || !text.trim()} aria-label="Send"><Send size={16} /></button>
          </form>
        </div>
      )}

      <button
        type="button"
        className="cz-bot-toggle"
        {...dragHandlers}
        onClick={(e) => {
          // e.detail is 0 for keyboard presses, which always open the chat
          if (moved.current && e.detail !== 0) { moved.current = false; return; }
          setOpen(!open);
        }}
        title="Ask the assistant (drag to move)"
        aria-label="Open the assistant"
        aria-expanded={open}
      >
        <Bot size={28} />
      </button>
    </div>
  );
}
