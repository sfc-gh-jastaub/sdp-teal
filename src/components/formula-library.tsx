"use client";
import { useState, useEffect, useCallback, useMemo } from "react";
import { apiFetch } from "@/lib/api-fetch";
import { parseExpression, buildDependencyGraph, evaluate, type FormulaRow } from "@/lib/calc-engine";

// Formula Library — driver & module formulas (FORMULA_DEF): browse, edit, validate, test, save.
// Embedded as the second tab of Calculation Maintenance (/admin-calc?tab=library).

type Row = FormulaRow & { accountName?: string; updatedAt?: string };

const TYPE_STYLE: Record<string, { bg: string; fg: string }> = {
  INPUT: { bg: "#dcfce7", fg: "#166534" }, FORMULA: { bg: "#dbeafe", fg: "#1e40af" },
  AGG: { bg: "#fef3c7", fg: "#92400e" }, ALLOCATION: { bg: "#f3e8ff", fg: "#6b21a8" }, TIME: { bg: "#fce7f3", fg: "#9d174d" },
};

function TypeBadge({ type }: { type: string }) {
  const c = TYPE_STYLE[type] || TYPE_STYLE.INPUT;
  return <span style={{ fontSize: 9, padding: "1px 6px", borderRadius: 3, background: c.bg, color: c.fg, fontWeight: 600 }}>{type}</span>;
}

export function FormulaLibrary({ planValues = {} }: { planValues?: Record<string, number> }) {
  const [formulas, setFormulas] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Row | null>(null);
  const [expression, setExpression] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [validation, setValidation] = useState<{ valid: boolean; error?: string; refs?: string[] } | null>(null);
  const [testResult, setTestResult] = useState<{ input: Record<string, number>; output: number; sample: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const fetchFormulas = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<any>("/api/coa/formulas");
      // apiFetch unwraps { data } -> { items, total }
      const raw: any[] = data?.items || data?.data?.items || data?.formulas || (Array.isArray(data) ? data : []);
      setFormulas(raw.map((r: any) => ({
        formulaId: r.formulaId || r.formula_id || "", accountCode: r.accountCode || r.account_code || "",
        accountName: r.accountName || r.account_name || "",
        calcType: r.calcType || r.calc_type || "INPUT", expression: r.expression || "",
        timeOperator: r.timeOperator || r.time_operator || null, allocBasis: r.allocBasis || r.alloc_basis || null,
        sortPriority: r.sortPriority || r.sort_priority || 0, formulaSource: r.formulaSource || r.formula_source || "MANUAL",
        aiConfidence: r.aiConfidence || r.ai_confidence || null, isActive: r.isActive ?? r.is_active ?? true,
        updatedAt: r.updatedAt || r.updated_at || "",
      })));
    } catch { setFormulas([]); } finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchFormulas(); }, [fetchFormulas]);

  const types = useMemo(() => Array.from(new Set(formulas.map(f => f.calcType))).sort(), [formulas]);
  const grouped = useMemo(() => {
    const t = search.toLowerCase();
    const groups: Record<string, Row[]> = {};
    for (const f of formulas) {
      if (typeFilter !== "ALL" && f.calcType !== typeFilter) continue;
      if (t && !f.accountCode.toLowerCase().includes(t) && !(f.expression || "").toLowerCase().includes(t) && !(f.accountName || "").toLowerCase().includes(t)) continue;
      (groups[f.calcType] ||= []).push(f);
    }
    return groups;
  }, [formulas, search, typeFilter]);

  const graphData = useMemo(() => {
    if (!selected) return null;
    const graph = buildDependencyGraph(formulas.filter(f => f.isActive));
    const upstream = graph.get(selected.accountCode) || [];
    const downstream: string[] = [];
    for (const [a, deps] of graph.entries()) if (deps.includes(selected.accountCode)) downstream.push(a);
    return { upstream, downstream };
  }, [selected, formulas]);

  const handleSelect = (f: Row) => {
    setSelected(f); setExpression(f.expression || ""); setValidation(null); setTestResult(null); setMessage(null);
  };

  const validate = () => {
    const result = parseExpression(expression);
    const v = { valid: !result.error, error: result.error || undefined, refs: result.refs };
    setValidation(v);
    return v;
  };

  const handleTest = () => {
    const parsed = parseExpression(expression);
    if (!parsed.ast) { setValidation({ valid: false, error: parsed.error || "Cannot parse expression" }); setTestResult(null); return; }
    const inputs: Record<string, number> = {};
    const values = new Map<string, number>();
    let sample = false;
    for (const ref of parsed.refs || []) {
      let val = planValues[ref];
      if (val === undefined) { val = 100; sample = true; }
      inputs[ref] = val;
      values.set(ref, val);
    }
    setTestResult({ input: inputs, output: evaluate(parsed.ast, values), sample });
  };

  const handleSave = async () => {
    if (!selected) return;
    if (expression && !validate().valid) return;
    setSaving(true); setMessage(null);
    try {
      const res = await apiFetch<any>("/api/coa/formulas", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountCode: selected.accountCode, expression, calcType: selected.calcType }),
      });
      if (!res) throw new Error("Save failed — check the expression and try again");
      setMessage({ ok: true, text: `Saved ${selected.accountCode} — previous version retained as inactive` });
      await fetchFormulas();
    } catch (e: any) {
      setMessage({ ok: false, text: e?.message || "Save failed" });
    } finally { setSaving(false); }
  };

  const fmt = (v: number) => Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1e3 ? `${(v / 1e3).toFixed(1)}K` : v.toFixed(2);
  const card = { background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8 } as const;
  const btn = { background: "var(--bg-hover)", border: "1px solid var(--bg-card-border)", borderRadius: 4, padding: "4px 12px", fontSize: 11, cursor: "pointer", color: "var(--text-primary)" } as const;

  return (
    <div style={{ display: "grid", gridTemplateColumns: "300px 1fr", gap: 16, minHeight: 0, flex: 1, overflow: "hidden" }}>
      {/* Left: formula list */}
      <div style={{ ...card, padding: 12, overflow: "auto" }}>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search code, name or expression..."
          style={{ width: "100%", padding: "6px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4, marginBottom: 6, background: "var(--bg-primary)", color: "var(--text-primary)" }} />
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 8 }}>
          {["ALL", ...types].map(t => (
            <button key={t} onClick={() => setTypeFilter(t)} style={{ fontSize: 9, padding: "2px 8px", borderRadius: 10, cursor: "pointer", border: "1px solid var(--bg-card-border)",
              background: typeFilter === t ? "var(--accent)" : "transparent", color: typeFilter === t ? "#fff" : "var(--text-secondary)" }}>{t}</button>
          ))}
        </div>
        {loading ? <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>Loading formulas...</div>
          : formulas.length === 0 ? <div style={{ padding: 20, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>No formulas found in FORMULA_DEF.</div>
          : Object.entries(grouped).map(([type, list]) => (
            <div key={type} style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", padding: "4px 0", textTransform: "uppercase" }}>{type} ({list.length})</div>
              {list.map(f => (
                <button key={f.formulaId || f.accountCode} onClick={() => handleSelect(f)} title={f.expression || "Input"} style={{
                  display: "block", width: "100%", textAlign: "left", padding: "4px 8px", borderRadius: 3, border: "none", cursor: "pointer", fontSize: 11, fontFamily: "monospace",
                  background: selected?.accountCode === f.accountCode ? "rgba(41,181,232,0.12)" : "transparent", color: "var(--text-primary)",
                }}>{f.accountCode}</button>
              ))}
            </div>
          ))}
      </div>

      {/* Right: editor, test, dependencies */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12, overflow: "auto" }}>
        <div style={{ ...card, padding: 16 }}>
          {selected ? (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, gap: 8 }}>
                <div>
                  <span style={{ fontSize: 15, fontWeight: 700, fontFamily: "monospace", color: "var(--text-primary)" }}>{selected.accountCode}</span>{" "}
                  <TypeBadge type={selected.calcType} />
                  {selected.accountName && selected.accountName !== selected.accountCode && <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>{selected.accountName}</div>}
                </div>
                <div style={{ display: "flex", gap: 4 }}>
                  <button onClick={validate} style={btn}>Validate</button>
                  <button onClick={handleTest} disabled={!expression} style={btn}>Test</button>
                  <button onClick={handleSave} disabled={saving} style={{ ...btn, background: "var(--accent)", color: "#fff", border: "none", fontWeight: 600, padding: "4px 16px" }}>
                    {saving ? "Saving..." : "Save"}
                  </button>
                </div>
              </div>
              {selected.calcType === "INPUT" && !expression
                ? <div style={{ fontSize: 12, color: "var(--text-muted)", padding: "10px 0" }}>Input driver — values are entered in the planning grids. Add an expression to turn it into a formula.</div>
                : null}
              <textarea value={expression} onChange={e => { setExpression(e.target.value); setValidation(null); setTestResult(null); setMessage(null); }}
                spellCheck={false} placeholder="e.g. pxq-Cooking-units * pxq-Cooking-price"
                style={{ width: "100%", padding: 10, fontSize: 13, fontFamily: "monospace", border: "1px solid var(--bg-card-border)", borderRadius: 4, minHeight: 80, resize: "vertical", color: "var(--text-primary)",
                  background: validation ? (validation.valid ? "rgba(22,163,74,0.06)" : "rgba(220,38,38,0.06)") : "var(--bg-primary)" }} />
              {validation && (
                <div style={{ marginTop: 4, fontSize: 11, color: validation.valid ? "var(--success)" : "var(--error)" }}>
                  {validation.valid ? `Valid — references: ${validation.refs?.join(", ") || "none"}` : `Error: ${validation.error}`}
                </div>
              )}
              {message && <div style={{ marginTop: 6, fontSize: 11, fontWeight: 600, color: message.ok ? "var(--success)" : "var(--error)" }}>{message.text}</div>}
            </>
          ) : (
            <div style={{ padding: 30, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>Select a formula to view and edit it.</div>
          )}
        </div>

        {testResult && (
          <div style={{ ...card, padding: 12 }}>
            <h3 style={{ fontSize: 11, fontWeight: 600, margin: "0 0 6px", color: "var(--text-muted)", textTransform: "uppercase" }}>Test Execution</h3>
            <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", fontSize: 12, fontFamily: "monospace" }}>
              <div>{Object.entries(testResult.input).map(([k, v]) => <span key={k} style={{ marginRight: 10 }}>[{k}] = {fmt(v)}</span>)}</div>
              <span style={{ color: "var(--text-muted)" }}>→</span>
              <span style={{ fontWeight: 700, color: "var(--accent)" }}>{fmt(testResult.output)}</span>
            </div>
            {testResult.sample && <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 4 }}>Inputs without a plan value use 100 as a sample.</div>}
          </div>
        )}

        <div style={{ ...card, padding: 12 }}>
          <h3 style={{ fontSize: 11, fontWeight: 600, margin: "0 0 8px", color: "var(--text-muted)", textTransform: "uppercase" }}>Dependencies</h3>
          {graphData ? (
            <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
              <div>
                <div style={{ fontSize: 10, fontWeight: 600, color: "var(--success)", marginBottom: 4 }}>Upstream ({graphData.upstream.length})</div>
                {graphData.upstream.length === 0 ? <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Leaf input</span>
                  : graphData.upstream.map(u => <div key={u} style={{ fontSize: 11, fontFamily: "monospace", padding: "1px 4px", background: "rgba(22,163,74,0.1)", borderRadius: 2, marginBottom: 2 }}>{u}</div>)}
              </div>
              <div style={{ fontSize: 18, color: "var(--text-muted)", paddingTop: 4 }}>→</div>
              <div style={{ padding: "4px 12px", background: "rgba(41,181,232,0.12)", borderRadius: 4, fontWeight: 700, fontFamily: "monospace", fontSize: 13 }}>{selected?.accountCode}</div>
              <div style={{ fontSize: 18, color: "var(--text-muted)", paddingTop: 4 }}>→</div>
              <div>
                <div style={{ fontSize: 10, fontWeight: 600, color: "var(--warning)", marginBottom: 4 }}>Downstream ({graphData.downstream.length})</div>
                {graphData.downstream.length === 0 ? <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Terminal</span>
                  : graphData.downstream.map(d => <div key={d} style={{ fontSize: 11, fontFamily: "monospace", padding: "1px 4px", background: "rgba(217,119,6,0.1)", borderRadius: 2, marginBottom: 2 }}>{d}</div>)}
              </div>
            </div>
          ) : <div style={{ padding: 12, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>Select a formula.</div>}
        </div>
      </div>
    </div>
  );
}
