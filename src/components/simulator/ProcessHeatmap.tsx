"use client";
import type { ProcessConfig, MonthlyBreakdown } from "@/lib/simulator/types";

interface Props {
  processes: ProcessConfig[];
  monthlyBreakdown: MonthlyBreakdown[];
}

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function getCellColor(intensity: number, max: number): string {
  if (max === 0) return "rgba(41,181,232,0.04)";
  const ratio = Math.min(intensity / max, 1);
  const alpha = 0.06 + ratio * 0.45;
  return `rgba(41,181,232,${alpha.toFixed(2)})`;
}

export function ProcessHeatmap({ processes, monthlyBreakdown }: Props) {
  const enabledProcesses = processes.filter(p => p.enabled);

  // Build a matrix: process × month
  // Weight = normalized activity per month (based on activeMonths and frequency)
  const matrix: number[][] = [];
  let globalMax = 0;

  for (const proc of enabledProcesses) {
    const row: number[] = [];
    const cyclesPerYear = proc.frequencyPerYear;
    const activeDaysPerCycle = proc.activeWeeksPerCycle * 5;
    const totalUsers = proc.writeUsers + proc.readUsers;
    const totalQueriesPerDay = proc.writeUsers * proc.sessionsPerDayWrite * proc.queriesPerSessionWrite
      + proc.readUsers * proc.sessionsPerDayRead * proc.queriesPerSessionRead;

    for (let m = 0; m < 12; m++) {
      if (proc.activeMonths.includes(m)) {
        const monthlyIntensity = (cyclesPerYear / proc.activeMonths.length) * activeDaysPerCycle * totalQueriesPerDay;
        row.push(monthlyIntensity);
        if (monthlyIntensity > globalMax) globalMax = monthlyIntensity;
      } else {
        row.push(0);
      }
    }
    matrix.push(row);
  }

  return (
    <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
      <h3 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", margin: "0 0 12px" }}>
        Process-Level Activity Heatmap
      </h3>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left", padding: "4px 8px", color: "var(--text-muted)", fontWeight: 500 }}>Process</th>
              {MONTH_LABELS.map(m => (
                <th key={m} style={{ textAlign: "center", padding: "4px 4px", color: "var(--text-muted)", fontWeight: 500, width: 48 }}>{m}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {enabledProcesses.map((proc, i) => (
              <tr key={proc.id}>
                <td style={{ padding: "3px 8px", color: "var(--text-secondary)", whiteSpace: "nowrap", maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis" }}>
                  {proc.name}
                </td>
                {matrix[i].map((val, m) => (
                  <td key={m} style={{ padding: 2, textAlign: "center" }}>
                    <div style={{
                      background: getCellColor(val, globalMax),
                      borderRadius: 3,
                      padding: "4px 0",
                      fontSize: 9,
                      color: val > 0 ? "var(--text-primary)" : "transparent",
                      fontWeight: 600,
                    }}>
                      {val > 0 ? (val > 1000 ? `${(val / 1000).toFixed(0)}k` : Math.round(val)) : ""}
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 8 }}>
        Cell intensity = estimated query-equivalents per month. Darker = higher consumption.
      </div>
    </div>
  );
}
