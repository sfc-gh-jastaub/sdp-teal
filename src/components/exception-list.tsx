"use client";
import { useState, useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { apiFetch } from "@/lib/api-fetch";

interface Exception {
  id: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
  dimensions: Record<string, string>;
  deviation_pct: number;
  metric: string;
  rationale: string;
  composite_score: number;
}

export function ExceptionList() {
  const [exceptions, setExceptions] = useState<Exception[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<any>("/api/exceptions")
      .then(data => {
        if (data) {
          const sorted = (data.exceptions || data || []).sort(
            (a: Exception, b: Exception) => b.composite_score - a.composite_score
          );
          setExceptions(sorted);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const severityColor = (sev: string) => {
    switch (sev) {
      case "HIGH": return "var(--error)";
      case "MEDIUM": return "var(--warning)";
      default: return "var(--text-muted)";
    }
  };

  if (loading) {
    return (
      <div className="card" style={{ padding: "2rem", textAlign: "center", color: "var(--text-muted)" }}>
        Loading exceptions...
      </div>
    );
  }

  if (exceptions.length === 0) {
    return (
      <div className="card" style={{ padding: "2rem", textAlign: "center", color: "var(--text-muted)" }}>
        <AlertTriangle size={24} style={{ margin: "0 auto 8px", opacity: 0.4 }} />
        <p style={{ fontSize: 13 }}>No exceptions detected</p>
      </div>
    );
  }

  return (
    <div className="card" style={{ padding: "1rem" }}>
      <h4 style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginBottom: 12 }}>
        Exceptions ({exceptions.length})
      </h4>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {exceptions.map(exc => {
          const dimPath = Object.values(exc.dimensions).join(" / ");
          const truncatedRationale = exc.rationale.length > 100
            ? exc.rationale.slice(0, 100) + "..."
            : exc.rationale;

          return (
            <div
              key={exc.id}
              style={{
                background: "var(--bg-primary)",
                border: "1px solid var(--bg-card-border)",
                borderRadius: 8,
                padding: 12,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span
                    style={{
                      background: severityColor(exc.severity),
                      color: "#fff",
                      borderRadius: 4,
                      padding: "2px 6px",
                      fontSize: 9,
                      fontWeight: 700,
                      textTransform: "uppercase",
                    }}
                  >
                    {exc.severity}
                  </span>
                  <span style={{ fontSize: 11, color: "var(--text-secondary)", fontWeight: 500 }}>
                    {dimPath}
                  </span>
                </div>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: exc.deviation_pct >= 0 ? "var(--error)" : "var(--success)",
                  }}
                >
                  {exc.deviation_pct >= 0 ? "+" : ""}{exc.deviation_pct.toFixed(1)}%
                </span>
              </div>
              <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 4 }}>
                {exc.metric}
              </div>
              <p style={{ fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.4, margin: 0 }}>
                {truncatedRationale}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
