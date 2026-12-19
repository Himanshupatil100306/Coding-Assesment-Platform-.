import React, { useEffect, useState } from "react";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Scroll animations for the landing page.
 *  - elements with data-reveal appear when they scroll into view
 *  - --lp-progress (0 to 1) drives the top progress bar, --lp-y drives the parallax
 *  - --lp-steps (0 to 1) fills the line of the "How it works" section
 */
export function useScrollEffects(rootRef) {
  // Runs after every render, so elements that React creates later are observed too.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !("IntersectionObserver" in window)) return undefined;
    root.classList.add("lp-anim"); // content is only hidden once the script that shows it is running
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.setAttribute("data-shown", "");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15 }
    );
    root.querySelectorAll("[data-reveal]:not([data-shown])").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  });

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      root.style.setProperty("--lp-progress", max > 0 ? Math.min(1, y / max) : 0);
      root.style.setProperty("--lp-y", reducedMotion() ? 0 : Math.min(y, 700));
      root.toggleAttribute("data-scrolled", y > 20);
      const steps = root.querySelector(".lp-steps");
      if (steps) {
        const box = steps.getBoundingClientRect();
        const done = (window.innerHeight * 0.85 - box.top) / (box.height + window.innerHeight * 0.2);
        root.style.setProperty("--lp-steps", Math.max(0, Math.min(1, done)));
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [rootRef]);
}

/** Moves a soft light with the mouse over a card and tilts the card slightly. */
export const cardMotion = {
  onMouseMove: (e) => {
    const card = e.currentTarget;
    const box = card.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    card.style.setProperty("--mx", `${x * 100}%`);
    card.style.setProperty("--my", `${y * 100}%`);
    if (!reducedMotion()) {
      card.style.transform = `perspective(700px) rotateX(${(0.5 - y) * 8}deg) rotateY(${(x - 0.5) * 8}deg) translateY(-6px)`;
    }
  },
  onMouseLeave: (e) => {
    e.currentTarget.style.transform = "";
  }
};

// A small "live" code window: the code types itself, then shows the verdict, then starts again.
const CODE = "int[] nums = {2, 7, 11, 15};\nint[] ans = twoSum(nums, 9);\nsubmit(ans);";

export function LiveCodeCard({ verdict }) {
  const [count, setCount] = useState(() => (reducedMotion() ? CODE.length : 0));

  useEffect(() => {
    if (reducedMotion()) return undefined;
    const done = count >= CODE.length;
    const timer = setTimeout(() => setCount(done ? 0 : count + 1), done ? 3000 : 55);
    return () => clearTimeout(timer);
  }, [count]);

  return (
    <div className="lp-float lp-float-verdict" aria-hidden="true">
      <div className="lp-dots"><i /><i /><i /></div>
      <pre className="lp-code">
        {CODE.slice(0, count)}
        <span className="lp-caret" />
      </pre>
      <div className={`lp-verdict ${count >= CODE.length ? "on" : ""}`}>{verdict}</div>
    </div>
  );
}
