"use client";
import { useState, useEffect } from "react";
import type { SpreadAxis, AllocationMethod, AllocationResult } from "@/lib/breakback-types";
import { apiFetch } from "@/lib/api-fetch";

interface BreakbackModalProps {
  open: boolean;
  onClose: () => void;
  onCommit: (allocations: AllocationResult[]) => void;
  cellLabel: string;
  currentValue: number;
  newValue: number;
  availableAxes: SpreadAxis[];
  axisLabels: Record<string, string>;
  context: {
    account_code: string;
    dim_primary: string;
    dim_secondary: string;
    dim_tertiary: string;
    dim_quaternary: string;
    period: string;
    view_mode: string;
    version_id: number;
  };
}

const AXIS_DESCRIPTIONS: Record<SpreadAxis, string> = {
  account: "Account hierarchy (leaf accounts)",
  dim_primary: "All members",
  dim_secondary: "All members",
  dim_tertiary: "All members",
  dim_quaternary: "All members",
  period: "All months",
};

const METHOD_LABELS: Record<AllocationMethod, string> = {
  equal: "Equal Split",
  proportional_plan: "Proportional to Plan",
  proportional_actuals: "Proportional to Actuals",
  spread_delta: "Spread Delta Only",
  fill_plug: "Fill Plug Member",
};

export function BreakbackModal({
  open, onClose, onCommit, cellLabel, currentValue, newValue,
  availableAxes, axisLabels, context,
}: BreakbackModalProps) {
  const [step, setStep] = useState<"axis" | "preview">(availableAxes.length === 1 ? "preview" : "axis");
  const [selectedAxis, setSelectedAxis] = useState<SpreadAxis>(availableAxes[0]);
  const [method, setMethod] = useState<AllocationMethod>("proportional_plan");
  const [allocations, setAllocations] = useState<AllocationResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [editNewValue, setEditNewValue] = useState(newValue);

  useEffect(() => { setEditNewValue(newValue); }, [newValue]);

  useEffect(() => {
    if (!open) {
      setStep(availableAxes.length === 1 ? "preview" : "axis");
      setSelectedAxis(availableAxes[0]);
      setAllocations([]);
    }
  }, [open, availableAxes]);

  useEffect(() => {
    if (open && step === "preview" && editNewValue > 0) fetchPreview();
  }, [open, step, selectedAxis, method, editNewValue]);

  const fetchPreview = async () => {
    setLoading(true);
    try {
      const data = await apiFetch<any>("/api/plan/breakback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          new_total: editNewValue,
          version_id: context.version_id,
          account_code: context.account_code,
          dim_primary: context.dim_primary,
          dim_secondary: context.dim_secondary,
          dim_tertiary: context.dim_tertiary,
          dim_quaternary: context.dim_quaternary,
          period: context.period,
          view_mode: context.view_mode,
          spread_axis: selectedAxis,
          allocation_method: method,
        }),
      });
      if (data?.allocations) setAllocations(data.allocations);
    } catch {}
    setLoading(false);
  };

  const handleCommit = () => {
    onCommit(allocations);
    onClose();
  };

  const handleChildEdit = (idx: number, val: number) => {
    const updated = [...allocations];
    const oldVal = updated[idx].new_value;
    updated[idx] = { ...updated[idx], new_value: val, delta: val - updated[idx].current_amount };
    // Redistribute the difference across other rows proportionally
    const diff = oldVal - val;
    const others = updated.filter((_, i) => i !== idx);
    const othersTotal = others.reduce((s, a) => s + a.new_value, 0);
    if (othersTotal > 0 && diff !== 0) {
      for (let i = 0; i < updated.length; i++) {
        if (i === idx) continue;
        const weight = updated[i].new_value / othersTotal;
        updated[i] = {
          ...updated[i],
          new_value: Math.round((updated[i].new_value + diff * weight) * 100) / 100,
          delta: Math.round((updated[i].new_value + diff * weight - updated[i].current_amount) * 100) / 100,
        };
      }
    }
    setAllocations(updated);
  };

  if (!open) return null;

  const delta = editNewValue - currentValue;
  const fmtNum = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : n.toFixed(0);

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.25)", zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 6, padding: 24, width: 580, maxHeight: "80vh", overflow: "auto" }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>Break-Back: {cellLabel}</div>
            <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>
              New target: <input
                type="number"
                value={editNewValue}
                onChange={(e) => setEditNewValue(parseFloat(e.target.value) || 0)}
                style={{ width: 100, fontSize: 12, fontWeight: 600, border: "1px solid var(--accent)", borderRadius: 3, padding: "2px 6px", textAlign: "right", background: "var(--bg-card)", color: "var(--text-primary)" }}
              /> &nbsp; Original: {fmtNum(currentValue)} &nbsp;
              <span style={{ color: delta >= 0 ? "var(--success)" : "var(--error)" }}>
                {delta >= 0 ? "+" : ""}{fmtNum(delta)}
              </span>
            </div>
          </div>
          <button onClick={onClose} style={{ fontSize: 16, color: "var(--text-muted)", background: "none", border: "none", cursor: "pointer" }}>x</button>
        </div>

        {/* Step 1: Axis Selection */}
        {step === "axis" && (
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.05em" }}>
              Spread across:
            </div>
            {availableAxes.map((axis) => (
              <label key={axis} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 0", cursor: "pointer" }}>
                <input type="radio" name="axis" checked={selectedAxis === axis} onChange={() => setSelectedAxis(axis)} />
                <span style={{ fontSize: 12, color: "var(--text-primary)" }}>
                  {axisLabels[axis] || axis} <span style={{ color: "var(--text-muted)" }}>({AXIS_DESCRIPTIONS[axis]})</span>
                </span>
              </label>
            ))}
            <div style={{ marginTop: 16, display: "flex", justifyContent: "flex-end" }}>
              <button onClick={() => setStep("preview")} style={{ fontSize: 12, fontWeight: 600, background: "var(--accent)", color: "#fff", border: "none", borderRadius: 4, padding: "8px 16px", cursor: "pointer" }}>
                Preview allocation &rarr;
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Allocation Preview */}
        {step === "preview" && (
          <div>
            {/* Method selector */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Method:</span>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as AllocationMethod)}
                style={{ fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "4px 8px", background: "var(--bg-card)", color: "var(--text-primary)" }}
              >
                {Object.entries(METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>

            {/* Allocation table */}
            {loading ? (
              <div style={{ fontSize: 12, color: "var(--text-muted)", padding: 16 }}>Calculating...</div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th style={{ fontSize: 11, fontWeight: 500, color: "var(--text-muted)", textAlign: "left", padding: "6px 8px", borderBottom: "1px solid var(--bg-card-border)" }}>Member</th>
                      <th style={{ fontSize: 11, fontWeight: 500, color: "var(--text-muted)", textAlign: "right", padding: "6px 8px", borderBottom: "1px solid var(--bg-card-border)" }}>Current</th>
                      <th style={{ fontSize: 11, fontWeight: 500, color: "var(--text-muted)", textAlign: "right", padding: "6px 8px", borderBottom: "1px solid var(--bg-card-border)" }}>New</th>
                      <th style={{ fontSize: 11, fontWeight: 500, color: "var(--text-muted)", textAlign: "right", padding: "6px 8px", borderBottom: "1px solid var(--bg-card-border)" }}>Delta</th>
                      <th style={{ fontSize: 11, fontWeight: 500, color: "var(--text-muted)", textAlign: "right", padding: "6px 8px", borderBottom: "1px solid var(--bg-card-border)" }}>Share %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allocations.map((a, idx) => (
                      <tr key={a.key}>
                        <td style={{ fontSize: 12, padding: "5px 8px", borderBottom: "1px solid var(--bg-card-border)", color: "var(--text-primary)" }}>{a.label}</td>
                        <td style={{ fontSize: 12, padding: "5px 8px", borderBottom: "1px solid var(--bg-card-border)", textAlign: "right", fontVariantNumeric: "tabular-nums", color: "var(--text-secondary)" }}>{fmtNum(a.current_amount)}</td>
                        <td style={{ fontSize: 12, padding: "5px 8px", borderBottom: "1px solid var(--bg-card-border)", textAlign: "right" }}>
                          <input
                            type="number"
                            value={Math.round(a.new_value)}
                            onChange={(e) => handleChildEdit(idx, parseFloat(e.target.value) || 0)}
                            style={{ width: 80, fontSize: 12, textAlign: "right", border: "1px solid var(--bg-card-border)", borderRadius: 3, padding: "2px 4px", background: "var(--bg-card)", color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}
                          />
                        </td>
                        <td style={{ fontSize: 12, padding: "5px 8px", borderBottom: "1px solid var(--bg-card-border)", textAlign: "right", fontVariantNumeric: "tabular-nums", color: a.delta >= 0 ? "var(--success)" : "var(--error)" }}>
                          {a.delta >= 0 ? "+" : ""}{fmtNum(a.delta)}
                        </td>
                        <td style={{ fontSize: 12, padding: "5px 8px", borderBottom: "1px solid var(--bg-card-border)", textAlign: "right", fontVariantNumeric: "tabular-nums", color: "var(--text-muted)" }}>{a.share_pct.toFixed(1)}%</td>
                      </tr>
                    ))}
                    {/* Total row */}
                    <tr>
                      <td style={{ fontSize: 12, padding: "5px 8px", fontWeight: 600, color: "var(--text-primary)" }}>Total</td>
                      <td style={{ fontSize: 12, padding: "5px 8px", textAlign: "right", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{fmtNum(currentValue)}</td>
                      <td style={{ fontSize: 12, padding: "5px 8px", textAlign: "right", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{fmtNum(allocations.reduce((s, a) => s + a.new_value, 0))}</td>
                      <td style={{ fontSize: 12, padding: "5px 8px", textAlign: "right", fontWeight: 600, fontVariantNumeric: "tabular-nums", color: delta >= 0 ? "var(--success)" : "var(--error)" }}>{delta >= 0 ? "+" : ""}{fmtNum(delta)}</td>
                      <td style={{ fontSize: 12, padding: "5px 8px", textAlign: "right", fontWeight: 600, color: "var(--text-muted)" }}>100%</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {/* Actions */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16 }}>
              {availableAxes.length > 1 && (
                <button onClick={() => setStep("axis")} style={{ fontSize: 11, color: "var(--text-muted)", background: "none", border: "none", cursor: "pointer" }}>
                  &larr; Change axis
                </button>
              )}
              <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
                <button onClick={onClose} style={{ fontSize: 12, padding: "8px 16px", border: "1px solid var(--bg-card-border)", borderRadius: 4, background: "var(--bg-card)", color: "var(--text-secondary)", cursor: "pointer" }}>
                  Cancel
                </button>
                <button onClick={handleCommit} disabled={loading || allocations.length === 0} style={{ fontSize: 12, fontWeight: 600, padding: "8px 16px", background: "var(--accent)", color: "#fff", border: "none", borderRadius: 4, cursor: "pointer", opacity: loading ? 0.5 : 1 }}>
                  Apply Break-Back
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
