"use client";
import { useState, useEffect } from "react";

const STORAGE_KEY = "fdf-ai-tooltip-dismissed";

export function AiSparkTooltip({ children, id }: { children: React.ReactNode; id: string }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const dismissed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    if (!dismissed[id]) {
      const timer = setTimeout(() => setShow(true), 800);
      return () => clearTimeout(timer);
    }
  }, [id]);

  const dismiss = () => {
    setShow(false);
    const dismissed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    dismissed[id] = true;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dismissed));
  };

  return (
    <span style={{ position: "relative", display: "inline-block" }}>
      {children}
      {show && (
        <div style={{
          position: "absolute", bottom: "calc(100% + 6px)", left: "50%", transform: "translateX(-50%)",
          background: "var(--bg-card)", border: "1px solid var(--ai-edge)", borderRadius: "var(--radius-sm)",
          padding: "8px 12px", fontSize: 11, color: "var(--text-secondary)", width: 220,
          boxShadow: "var(--shadow-md)", zIndex: 100, lineHeight: 1.5,
        }}>
          <span style={{ color: "var(--ai-spark)", fontWeight: 600 }}>✦</span> This value was suggested by Cortex AI based on historical patterns and external signals.
          You can accept, modify, or dismiss it.
          <button onClick={dismiss} style={{
            display: "block", marginTop: 6, fontSize: 10, color: "var(--accent)",
            background: "none", border: "none", cursor: "pointer", padding: 0, fontWeight: 600,
          }}>Got it</button>
          <div style={{ position: "absolute", bottom: -5, left: "50%", transform: "translateX(-50%) rotate(45deg)",
            width: 8, height: 8, background: "var(--bg-card)", border: "1px solid var(--ai-edge)",
            borderTop: "none", borderLeft: "none" }} />
        </div>
      )}
    </span>
  );
}
