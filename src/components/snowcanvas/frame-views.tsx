"use client";
// SNOWCANVAS frame renderers — one component per frame type, all drawing live data from
// /api/snowcanvas/canvas|frame (CANVAS secure views). Masked values (CANVAS_MASKED role) render as •••.
import { useMemo, useState } from "react";
import { EChart, useChartTheme } from "@/components/charts/echart";
import { Frame, MEASURES, Measure } from "@/lib/snowcanvas/frames";
import { CONFIG } from "@/lib/industry-config-data";
import { LineageButton } from "@/components/lineage/lineage-panel";
const FCL = CONFIG.versions.find(v => v.type === "FORECAST")?.label ?? "Forecast";
const CY = CONFIG.fiscalYear.currentYear;

export const fmt = (v: number | null | undefined, m: Measure = "revenue") => {
  if (v == null || !Number.isFinite(v)) return "•••";
  if (MEASURES[m]?.unit === "count") return Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : `${Math.round(v / 1e3).toLocaleString()}K`;
  const a = Math.abs(v), s = v < 0 ? "−" : "";
  return a >= 1e6 ? `${s}€${(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `${s}€${(a / 1e3).toFixed(0)}K` : `${s}€${a.toFixed(0)}`;
};
const signed = (v: number | null | undefined, m?: Measure) => (v == null ? "•••" : (v >= 0 ? "+" : "") + fmt(v, m).replace(/^−/, "−"));
const good = (d: number, m: Measure) => (MEASURES[m]?.cost ? d <= 0 : d >= 0);

export type Write = (body: Record<string, unknown>) => Promise<boolean>;
type P = { frame: Frame; data: any; height: number; onWrite: Write; onSelect: (dim: string, key: string) => void; readOnly: boolean; onText: (t: string) => void; onDraft: () => void; drafting: boolean };

export function FrameBody(p: P) {
  const d = p.data;
  if (!d) return <div className="scv-empty">Loading live data…</div>;
  if (d.error) return <div className="scv-empty scv-err">{d.error}</div>;
  const body = FrameView(p);
  if (p.frame.type === "AI_INSIGHT" || p.frame.type === "NARRATIVE" || p.frame.type === "DRIVER_INPUT") return body;
  return (
    <div style={{ position: "relative" }}>
      <span className="lineage-corner" style={{ position: "absolute", top: 0, right: 0, zIndex: 3 }}>
        <LineageButton size={20} title={(p.frame as any).title || p.frame.type} data={d} lineage={["/api/snowcanvas/frame", "/api/snowcanvas/canvas"]} />
      </span>
      {body}
    </div>
  );
}

function FrameView(p: P) {
  switch (p.frame.type) {
    case "KPI": return <Kpi {...p} />;
    case "CHART": return <Chart {...p} />;
    case "GRID": return <Grid {...p} />;
    case "DRIVER_INPUT": return <Driver {...p} />;
    case "SCENARIO_COMPARE": return <Scenario {...p} />;
    case "SANKEY": return <Sankey {...p} />;
    case "AI_INSIGHT": return <Insight {...p} />;
    case "NARRATIVE": return <Narrative {...p} />;
  }
}

function Kpi({ frame, data: d, height }: P) {
  const m = frame.config.measure || "ebit", t = useChartTheme();
  const vsBu = d.fc != null && d.bu != null ? d.fc - d.bu : null;
  const opt = useMemo(() => t && ({ grid: { left: 0, right: 0, top: 4, bottom: 0 }, xAxis: { type: "category", show: false, data: d.spark.map((_: any, i: number) => i) },
    yAxis: { type: "value", show: false, scale: true }, series: [{ type: "line", data: d.spark, smooth: true, symbol: "none", lineStyle: { width: 2, color: t.palette[2] }, areaStyle: { opacity: 0.12, color: t.palette[2] } }] }), [t, d.spark]);
  return (
    <div className="scv-kpi">
      <div className="scv-kpi-v">{fmt(d.fc, m)}</div>
      <div className="scv-kpi-s">{FCL} FY · <b className={vsBu == null ? "" : good(vsBu, m) ? "pos" : "neg"}>{signed(vsBu, m)}</b> vs Budget {fmt(d.bu, m)}</div>
      <div className="scv-kpi-row">
        <span>Actual YTD<b>{fmt(d.ac, m)}</b></span>
        <span>ML forecast<b>{fmt(d.ml, m)}</b><i>P10–P90 {fmt(d.mlLo, m)} – {fmt(d.mlHi, m)}</i></span>
      </div>
      {opt && height > 150 && <div style={{ marginTop: 6 }}><EChart option={opt as any} height={Math.max(28, height - 150)} /></div>}
    </div>
  );
}

function Chart({ frame, data: d, height, onSelect }: P) {
  const t = useChartTheme(), m = frame.config.measure || "ebit", kind = frame.config.chart || (frame.config.dim === "month" ? "line" : "bar");
  const opt = useMemo(() => t && ({
    color: t.palette, tooltip: { trigger: "axis", valueFormatter: (v: number) => fmt(v, m) },
    legend: { top: 0, textStyle: { color: t.muted, fontSize: 11 } }, grid: { left: 8, right: 12, top: 28, bottom: 4, containLabel: true },
    xAxis: { type: "category", data: d.keys, axisLabel: { color: t.muted, fontSize: 10, interval: 0, overflow: "truncate", width: 90 } },
    yAxis: { type: "value", axisLabel: { color: t.muted, fontSize: 10, formatter: (v: number) => fmt(v, m) }, splitLine: { lineStyle: { color: t.grid } } },
    series: d.series.map((s: any) => ({ name: s.name, type: kind === "line" ? "line" : "bar", stack: kind === "stacked" ? "s" : undefined, data: s.values, smooth: true, barMaxWidth: 28,
      lineStyle: s.name === "Budget" ? { type: "dashed" } : undefined, emphasis: { focus: "series" } })),
  }), [t, d, kind, m]);
  if (!opt) return null;
  const dim = frame.config.dim;
  return <ChartClick option={opt} height={height} onClick={dim === "entity" || dim === "business_line" ? (k: string) => onSelect(dim, k) : undefined} />;
}

function ChartClick({ option, height, onClick }: { option: any; height: number; onClick?: (k: string) => void }) {
  return <div>
    <EChart option={option} height={onClick ? height - 30 : height} />
    {onClick && <div className="scv-chips" title="Filter linked frames">{(option.xAxis.data as string[]).map(k => <button key={k} onClick={() => onClick(k)}>{k}</button>)}</div>}
  </div>;
}

function Grid({ frame, data: d, onWrite, readOnly }: P) {
  const m = frame.config.measure || "revenue";
  const [edit, setEdit] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const save = async (key: string, raw: string) => {
    setEdit(null);
    const n = Number(raw.replace(/[^\d.\-]/g, "")); if (!Number.isFinite(n) || !raw.trim()) return;
    const value = /k$/i.test(raw.trim()) ? n * 1e3 : /m$/i.test(raw.trim()) || n < 10000 ? n * 1e6 : n;
    setBusy(true); await onWrite({ dim: d.dim, key, value }); setBusy(false);
  };
  return (
    <div className="scv-grid-wrap">
      <table className="scv-grid">
        <thead><tr><th>{d.dim === "entity" ? "Legal entity" : "Business line"}</th><th>Q1</th><th>Q2</th><th>Q3</th><th className="fc">Q4 FC{d.editable && !readOnly ? " ✎" : ""}</th><th>FY FC</th><th>Budget</th><th>Δ</th></tr></thead>
        <tbody>{d.rows.map((r: any) => {
          const delta = r.fc != null && r.bu != null ? r.fc - r.bu : null;
          return <tr key={r.key}><td>{r.key}</td>{["Q1", "Q2", "Q3"].map(q => <td key={q}>{fmt(r.q[q], m)}</td>)}
            <td className="fc">{edit === r.key
              ? <input autoFocus defaultValue={((r.q.Q4 ?? 0) / 1e6).toFixed(2)} onBlur={e => save(r.key, e.target.value)} onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setEdit(null); }} />
              : <button disabled={!d.editable || readOnly || busy} onClick={() => setEdit(r.key)} title={d.editable && !readOnly ? "Edit Q4 (€M) — writes an audited override" : "Read-only"}>{fmt(r.q.Q4, m)}</button>}</td>
            <td><b>{fmt(r.fc, m)}</b></td><td>{fmt(r.bu, m)}</td><td className={delta == null ? "" : good(delta, m) ? "pos" : "neg"}>{signed(delta, m)}</td></tr>;
        })}</tbody>
      </table>
      {busy && <div className="scv-note">Writing override and recalculating…</div>}
    </div>
  );
}

function Driver({ frame, data: d, onWrite, readOnly }: P) {
  const m = frame.config.measure || "revenue";
  const [pct, setPct] = useState(0), [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  const apply = async () => { setBusy(true); setMsg(""); const okk = await onWrite({ pct, rationale: `SnowCanvas ${frame.title}: ${pct >= 0 ? "+" : ""}${pct}% Q4 ${MEASURES[m].label}` }); setBusy(false); if (okk) { setMsg(`Applied ${pct >= 0 ? "+" : ""}${pct}% — linked frames recalculated`); setPct(0); } };
  return (
    <div className="scv-driver">
      <div className="scv-driver-h">Q4 {MEASURES[m].label}{frame.config.entity ? ` · ${frame.config.entity}` : ""}{frame.config.businessLine ? ` · ${frame.config.businessLine}` : ""}</div>
      <div className="scv-kpi-v" style={{ fontSize: 22 }}>{fmt(d.q4 == null ? null : d.q4 * (1 + pct / 100), m)}</div>
      <div className="scv-kpi-s">now {fmt(d.q4, m)} · FY {fmt(d.fy, m)}</div>
      <input type="range" min={-15} max={15} step={0.5} value={pct} disabled={!d.writable || readOnly || busy} onChange={e => setPct(Number(e.target.value))} />
      <div className="scv-driver-f"><b className={pct === 0 ? "" : good(pct, m) ? "pos" : "neg"}>{pct >= 0 ? "+" : ""}{pct}%</b>
        <button className="scv-btn primary" disabled={!pct || readOnly || busy || !d.writable} onClick={apply}>{busy ? "Recalculating…" : "Apply driver"}</button></div>
      {readOnly && <div className="scv-note">Read-only demo — write-back runs on the Snowflake app.</div>}
      {msg && <div className="scv-note pos">{msg}</div>}
      {d.overrides?.length > 0 && <div className="scv-ov">{d.overrides.slice(0, 3).map((o: any) => (
        <div key={o.OVERRIDE_ID}><span>{fmt(+o.PREVIOUS_VALUE, m)} → {fmt(+o.NEW_VALUE, m)} · {o.USER_ID}</span>
          {!readOnly && <button onClick={() => onWrite({ undo: o.OVERRIDE_ID })} title="Undo this override">Undo</button>}</div>))}</div>}
    </div>
  );
}

function Scenario({ data: d, height }: P) {
  const t = useChartTheme();
  const opt = useMemo(() => {
    if (!t) return null;
    const b = d.bridge;
    const short: Record<string, string> = { "Budget": "Budget", "Down (ML P10)": "Down P10", "Base (Q3 FC)": "Base", "Up (ML P90)": "Up P90" };
    const steps = b ? [{ n: "Budget", v: b.bu, total: true }, { n: "Volume", v: b.vol }, { n: "Price/mix", v: b.price }, { n: "Q3 FC", v: b.fc, total: true }] : [];
    let run = 0; const base: number[] = [], val: any[] = [];
    for (const s of steps) {
      if (s.total) { base.push(0); val.push({ value: s.v, itemStyle: { color: t.palette[0] } }); run = s.v; }
      else { base.push(s.v >= 0 ? run : run + s.v); val.push({ value: Math.abs(s.v), itemStyle: { color: s.v >= 0 ? t.pos : t.neg }, label: s.v < 0 ? { position: "bottom" } : undefined }); run += s.v; }
    }
    const lo = b ? Math.min(b.bu, b.fc) * 0.97 : 0;
    return {
      bridge: { grid: { left: 8, right: 8, top: 24, bottom: 4, containLabel: true }, tooltip: { show: false },
        xAxis: { type: "category", data: steps.map(s => s.n), axisLabel: { color: t.muted, fontSize: 9.5, interval: 0, width: 52, overflow: "break" } },
        yAxis: { type: "value", min: lo, axisLabel: { color: t.muted, fontSize: 10, formatter: (v: number) => fmt(v) }, splitLine: { lineStyle: { color: t.grid } } },
        series: [{ type: "bar", stack: "w", data: base.map(x => Math.max(x, lo)), itemStyle: { color: "transparent" } },
          { type: "bar", stack: "w", data: val.map((x, i) => ({ ...x, value: steps[i].total ? x.value - lo : x.value })), barMaxWidth: 42,
            label: { show: true, position: "top", distance: 4, fontSize: 9.5, fontWeight: 700, color: t.text, formatter: (q: any) => steps[q.dataIndex].total ? fmt(steps[q.dataIndex].v) : signed(steps[q.dataIndex].v) } }] },
      scen: { grid: { left: 8, right: 8, top: 24, bottom: 4, containLabel: true }, color: [t.palette[0]],
        xAxis: { type: "category", data: d.scenarios.map((s: any) => short[s.name] || s.name), axisLabel: { color: t.muted, fontSize: 9.5, interval: 0, width: 52, overflow: "break" } },
        yAxis: { type: "value", axisLabel: { color: t.muted, fontSize: 10, formatter: (v: number) => fmt(v) }, splitLine: { lineStyle: { color: t.grid } } },
        series: [{ type: "bar", barMaxWidth: 42, data: d.scenarios.map((s: any, i: number) => ({ value: s.ebit, itemStyle: { color: i === 0 ? t.muted : i === 2 ? t.palette[0] : t.palette[2] } })),
          label: { show: true, position: "top", fontSize: 9.5, fontWeight: 700, color: t.text, formatter: (q: any) => fmt(q.value) } }] },
    };
  }, [t, d]);
  if (!opt) return null;
  return (
    <div className="scv-two">
      <div><div className="scv-sub">Revenue bridge Budget → Q3 FC (volume × price)</div>{d.masked ? <div className="scv-empty">•••</div> : <EChart option={opt.bridge as any} height={height - 24} />}</div>
      <div><div className="scv-sub">FY EBIT scenarios (ML volume P10 / P90 on Q4)</div><EChart option={opt.scen as any} height={height - 24} /></div>
    </div>
  );
}

function Sankey({ data: d, height }: P) {
  const t = useChartTheme();
  const opt = useMemo(() => t && !d.masked && ({
    tooltip: { trigger: "item", formatter: (q: any) => q.dataType === "edge" ? `${q.data.source} → ${q.data.target}: ${fmt(q.data.value)}` : q.name },
    series: [{ type: "sankey", left: 8, right: 110, top: 8, bottom: 8, nodeGap: 14, nodeWidth: 14, draggable: false, emphasis: { focus: "adjacency" },
      label: { color: t.text, fontSize: 11, formatter: (q: any) => `${q.name}  ${fmt(q.value)}` }, lineStyle: { color: "gradient", opacity: 0.35, curveness: 0.5 },
      data: [{ name: "Revenue", itemStyle: { color: t.palette[0] } }, { name: "Cost of sales", itemStyle: { color: t.neg } }, { name: "Gross profit", itemStyle: { color: t.palette[2] } },
        { name: "Opex", itemStyle: { color: "#F59E0B" } }, { name: "D&A", itemStyle: { color: t.muted } }, { name: "EBIT", itemStyle: { color: t.pos } }],
      links: [{ source: "Revenue", target: "Cost of sales", value: d.cogs }, { source: "Revenue", target: "Gross profit", value: d.rev - d.cogs },
        { source: "Gross profit", target: "Opex", value: d.opex }, { source: "Gross profit", target: "D&A", value: d.da }, { source: "Gross profit", target: "EBIT", value: Math.max(0, d.ebit) }] }],
  }), [t, d]);
  if (d.masked) return <div className="scv-empty">••• masked for your role</div>;
  return opt ? <><div className="scv-sub">{d.version} FY2026 · EBIT margin {((d.ebit / d.rev) * 100).toFixed(1)}%</div><EChart option={opt as any} height={height - 20} /></> : null;
}

function Insight({ frame, data: d }: P) {
  const m = frame.config.measure || "ebit";
  if (d.masked) return <div className="scv-empty">••• masked for your role</div>;
  return (
    <div className="scv-ins">
      <div className="scv-sub">Largest {MEASURES[m].label} variances Q3 FC vs Budget · total {signed(d.total, m)}</div>
      {d.items.map((x: any, i: number) => (
        <div key={i} className="scv-ins-r"><span className={`dot ${Math.abs(x.z) >= 1.5 ? "hot" : ""}`} title={`z = ${x.z.toFixed(1)}`} />
          <span className="who">{x.entity} · {x.bl}</span><span className={good(x.delta, m) ? "pos" : "neg"}>{signed(x.delta, m)}</span>
          <span className="muted">{Math.abs(x.z) >= 1.5 ? "outlier" : "driver"}</span></div>))}
    </div>
  );
}

function Narrative({ frame, readOnly, onText, onDraft, drafting }: P) {
  const [v, setV] = useState(frame.config.text || "");
  return (
    <div className="scv-narr">
      <textarea value={v} readOnly={readOnly} placeholder="Variance commentary — type here, or let Cortex draft it from the frames on this canvas." onChange={e => setV(e.target.value)} onBlur={() => v !== (frame.config.text || "") && onText(v)} />
      {!readOnly && <button className="scv-btn" disabled={drafting} onClick={onDraft}>{drafting ? "Cortex is drafting…" : "✨ Draft with Cortex"}</button>}
    </div>
  );
}
