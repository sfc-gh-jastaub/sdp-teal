"use client";
import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { BookOpen, ChevronRight, ChevronLeft, MousePointer2, MessageSquareText, Trophy, Clock } from "lucide-react";
import { DEMO_SCRIPTS, DEFAULT_DEMO_SCRIPT, type DemoPageScript } from "@/lib/demo-script";

function getScript(pathname: string): DemoPageScript {
  if (DEMO_SCRIPTS[pathname]) return DEMO_SCRIPTS[pathname];
  // Try partial match for report sub-pages
  for (const [key, script] of Object.entries(DEMO_SCRIPTS)) {
    if (pathname.startsWith(key) && key !== "/") return script;
  }
  return { ...DEFAULT_DEMO_SCRIPT, pageTitle: pathname.split("/").pop() || "Page" };
}

export function DemoScriptPanel() {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(false);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());
  const script = getScript(pathname);

  // Reset completed steps when page changes
  useEffect(() => { setCompletedSteps(new Set()); }, [pathname]);

  const toggleStep = (idx: number) => {
    setCompletedSteps(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx); else next.add(idx);
      return next;
    });
  };

  const progress = script.steps.length > 0 ? Math.round((completedSteps.size / script.steps.length) * 100) : 0;

  return (
    <div className={`demo-script-panel${expanded ? "" : " collapsed"}`}>
      {/* Collapsed tab */}
      {!expanded && (
        <div className="demo-script-tab" onClick={() => setExpanded(true)}>
          <BookOpen size={14} />
          <span>Demo Script</span>
        </div>
      )}

      {/* Expanded content */}
      {expanded && (
        <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
          {/* Header */}
          <div className="demo-script-header">
            <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1 }}>
              <BookOpen size={16} />
              <div>
                <div style={{ fontSize: 14, fontWeight: 700 }}>Demo Script</div>
                <div style={{ fontSize: 11, opacity: 0.8 }}>{script.pageTitle}</div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 10, opacity: 0.7, display: "flex", alignItems: "center", gap: 3 }}>
                <Clock size={10} /> {script.duration}
              </span>
              <button onClick={() => setExpanded(false)} style={{ background: "rgba(255,255,255,0.15)", border: "none", color: "inherit", cursor: "pointer", borderRadius: 4, width: 24, height: 24, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>

          {/* Progress bar */}
          <div style={{ padding: "0 16px", marginBottom: 8 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
              <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{completedSteps.size}/{script.steps.length} steps</span>
              <span style={{ fontSize: 10, color: progress === 100 ? "var(--success)" : "var(--text-muted)", fontWeight: 600 }}>{progress}%</span>
            </div>
            <div style={{ height: 3, background: "var(--bg-secondary)", borderRadius: 2, overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${progress}%`, background: progress === 100 ? "var(--success)" : "var(--accent)", borderRadius: 2, transition: "width 0.3s ease" }} />
            </div>
          </div>

          {/* Steps */}
          <div style={{ flex: 1, overflowY: "auto", padding: "0 12px 12px" }}>
            {script.steps.map((step, i) => {
              const done = completedSteps.has(i);
              return (
                <div
                  key={i}
                  onClick={() => toggleStep(i)}
                  style={{
                    padding: "10px 12px",
                    marginBottom: 6,
                    background: done ? "rgba(31,157,99,0.06)" : "var(--bg-card)",
                    border: `1px solid ${done ? "rgba(31,157,99,0.2)" : "var(--bg-card-border)"}`,
                    borderRadius: 8,
                    cursor: "pointer",
                    opacity: done ? 0.7 : 1,
                    transition: "all 0.2s ease",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                    {/* Step number / checkbox */}
                    <div style={{
                      width: 22, height: 22, borderRadius: "50%", flexShrink: 0,
                      background: done ? "var(--success)" : "var(--accent)",
                      color: "#fff", fontSize: 10, fontWeight: 700,
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                      {done ? "✓" : i + 1}
                    </div>
                    <div style={{ flex: 1 }}>
                      {/* Say */}
                      <div style={{ display: "flex", alignItems: "flex-start", gap: 6, marginBottom: step.click ? 6 : 0 }}>
                        <MessageSquareText size={12} style={{ color: "var(--accent)", flexShrink: 0, marginTop: 2 }} />
                        <span style={{ fontSize: 12, color: "var(--text-primary)", lineHeight: 1.5, textDecoration: done ? "line-through" : "none" }}>{step.say}</span>
                      </div>
                      {/* Click instruction */}
                      {step.click && (
                        <div style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: 0 }}>
                          <MousePointer2 size={11} style={{ color: "var(--warning)", flexShrink: 0 }} />
                          <span style={{ fontSize: 11, color: "var(--warning)", fontWeight: 500 }}>{step.click}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Value proposition */}
            <div style={{
              marginTop: 12,
              padding: "14px 14px",
              background: "linear-gradient(135deg, rgba(30,95,160,0.08), rgba(41,181,232,0.06))",
              border: "1px solid rgba(30,95,160,0.15)",
              borderRadius: 10,
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                <Trophy size={14} style={{ color: "var(--accent)" }} />
                <span style={{ fontSize: 12, fontWeight: 700, color: "var(--accent)" }}>Value vs Excel / EPM</span>
              </div>
              <p style={{ fontSize: 11, lineHeight: 1.7, color: "var(--text-secondary)", margin: 0, whiteSpace: "pre-line" }}>
                {script.value}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
