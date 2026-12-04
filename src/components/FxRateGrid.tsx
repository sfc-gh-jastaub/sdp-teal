"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { formatFxRate, formatFxPair } from "@/lib/currency/fx-formatter";

interface FxRateRow {
  rate_id: string;
  from_currency: string;
  to_currency: string;
  rate_type_id: string;
  period_key: string;
  rate: number;
  inverse_rate: number;
  source: string;
  loaded_at: string;
}

interface FxRateGridProps {
  onRateChange?: () => void;
}

export function FxRateGrid({ onRateChange }: FxRateGridProps) {
  const [rates, setRates] = useState<FxRateRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterFrom, setFilterFrom] = useState("");
  const [filterTo, setFilterTo] = useState("");
  const [filterType, setFilterType] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const fetchRates = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterFrom) params.set("from", filterFrom);
      if (filterTo) params.set("to", filterTo);
      if (filterType) params.set("rateType", filterType);
      const data = await apiFetch<FxRateRow[]>(`/api/fx/rates?${params}`);
      setRates(data || []);
    } catch {
      setRates([]);
    } finally {
      setLoading(false);
    }
  }, [filterFrom, filterTo, filterType]);

  useEffect(() => { fetchRates(); }, [fetchRates]);

  const handleSaveRate = async (row: FxRateRow, newRate: number) => {
    try {
      await apiFetch("/api/fx/rates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rates: [{
            fromCurrency: row.from_currency,
            toCurrency: row.to_currency,
            rateTypeId: row.rate_type_id,
            periodKey: row.period_key,
            rate: newRate,
            source: "MANUAL",
          }],
        }),
      });
      setEditingId(null);
      fetchRates();
      onRateChange?.();
    } catch (e) {
      console.error("Failed to save rate:", e);
    }
  };

  const startEdit = (row: FxRateRow) => {
    setEditingId(row.rate_id);
    setEditValue(String(row.rate));
    setTimeout(() => inputRef.current?.select(), 50);
  };

  const commitEdit = (row: FxRateRow) => {
    const num = parseFloat(editValue);
    if (!isNaN(num) && num > 0) {
      handleSaveRate(row, num);
    } else {
      setEditingId(null);
    }
  };

  // Detect gaps: group by from/to pair, check for missing periods
  const gaps = new Set<string>();
  const pairPeriods = new Map<string, Set<string>>();
  const allPeriods = new Set<string>();
  for (const r of rates) {
    allPeriods.add(r.period_key);
    const pair = `${r.from_currency}_${r.to_currency}_${r.rate_type_id}`;
    if (!pairPeriods.has(pair)) pairPeriods.set(pair, new Set());
    pairPeriods.get(pair)!.add(r.period_key);
  }
  for (const [pair, periods] of pairPeriods) {
    for (const p of allPeriods) {
      if (!periods.has(p)) gaps.add(`${pair}_${p}`);
    }
  }

  return (
    <div>
      {/* Filters */}
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <input
          placeholder="From (e.g. GBP)"
          value={filterFrom}
          onChange={(e) => setFilterFrom(e.target.value.toUpperCase())}
          style={{ width: 100, padding: "4px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4 }}
        />
        <input
          placeholder="To (e.g. USD)"
          value={filterTo}
          onChange={(e) => setFilterTo(e.target.value.toUpperCase())}
          style={{ width: 100, padding: "4px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4 }}
        />
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          style={{ padding: "4px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4 }}
        >
          <option value="">All Types</option>
          <option value="CLOSING">Closing</option>
          <option value="AVERAGE">Average</option>
          <option value="HISTORICAL">Historical</option>
          <option value="BUDGET">Budget</option>
        </select>
        {gaps.size > 0 && (
          <span style={{ fontSize: 11, color: "var(--warning)", display: "flex", alignItems: "center", gap: 4 }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--warning)", display: "inline-block" }} />
            {gaps.size} missing rate{gaps.size !== 1 ? "s" : ""} detected
          </span>
        )}
      </div>

      {/* Grid */}
      {loading ? (
        <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>Loading FX rates...</div>
      ) : rates.length === 0 ? (
        <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>
          No FX rates found. Use CSV upload or add rates manually.
        </div>
      ) : (
        <div style={{ overflow: "auto", maxHeight: 500 }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ background: "var(--bg-page)", borderBottom: "1px solid var(--bg-card-border)" }}>
                <th style={thStyle}>Pair</th>
                <th style={thStyle}>Type</th>
                <th style={thStyle}>Period</th>
                <th style={{ ...thStyle, textAlign: "right" }}>Rate</th>
                <th style={{ ...thStyle, textAlign: "right" }}>Inverse</th>
                <th style={thStyle}>Source</th>
                <th style={thStyle}>Updated</th>
              </tr>
            </thead>
            <tbody>
              {rates.map((r) => (
                <tr key={r.rate_id} style={{ borderBottom: "1px solid var(--bg-card-border)" }}>
                  <td style={tdStyle}>{formatFxPair(r.from_currency, r.to_currency)}</td>
                  <td style={tdStyle}>
                    <span style={{
                      fontSize: 10, padding: "1px 6px", borderRadius: 3,
                      background: r.rate_type_id === "CLOSING" ? "#dbeafe" : r.rate_type_id === "AVERAGE" ? "#dcfce7" : "#fef3c7",
                      color: r.rate_type_id === "CLOSING" ? "#1e40af" : r.rate_type_id === "AVERAGE" ? "#166534" : "#92400e",
                    }}>
                      {r.rate_type_id}
                    </span>
                  </td>
                  <td style={tdStyle}>{r.period_key}</td>
                  <td style={{ ...tdStyle, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                    {editingId === r.rate_id ? (
                      <input
                        ref={inputRef}
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") commitEdit(r); if (e.key === "Escape") setEditingId(null); }}
                        onBlur={() => commitEdit(r)}
                        style={{ width: 90, textAlign: "right", padding: "1px 4px", fontSize: 12, border: "1px solid #1E5FA0", borderRadius: 3, outline: "none" }}
                        autoFocus
                      />
                    ) : (
                      <span onClick={() => startEdit(r)} style={{ cursor: "pointer" }} title="Click to edit">
                        {formatFxRate(r.rate)}
                      </span>
                    )}
                  </td>
                  <td style={{ ...tdStyle, textAlign: "right", fontVariantNumeric: "tabular-nums", color: "var(--text-muted)" }}>
                    {formatFxRate(r.inverse_rate)}
                  </td>
                  <td style={tdStyle}>
                    <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{r.source}</span>
                  </td>
                  <td style={{ ...tdStyle, color: "var(--text-muted)", fontSize: 10 }}>
                    {r.loaded_at ? new Date(r.loaded_at).toLocaleDateString() : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const thStyle: React.CSSProperties = {
  padding: "6px 8px", textAlign: "left", fontSize: 10, fontWeight: 600,
  color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em",
};

const tdStyle: React.CSSProperties = {
  padding: "6px 8px", fontSize: 12, color: "var(--text-primary)",
};
