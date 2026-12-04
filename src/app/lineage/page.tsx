"use client";
import { useState, useMemo, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { apiFetch, IS_PAGES } from "@/lib/api-fetch";
import { DimensionSelectors } from "@/components/dimension-selectors";
import { CONFIG } from "@/lib/industry-config-data";

// Formula registry — seeded from DIM_CALC_DEFINITION (FACT_FORMULA_REGISTRY equivalent)
const FORMULA_REGISTRY = [
  { id: 1, metric_name: "Net Revenue", account_code: "NET_REV", formula_sql: "SUM(gross_revenue) - SUM(discounts)", formula_plain: "Gross Revenue minus Discounts & Allowances", upstream_metrics: "Gross Revenue,Discounts", formula_type: "ROLLUP" },
  { id: 2, metric_name: "Gross Revenue", account_code: "GROSS_REV", formula_sql: "SUM(units) * AVG(unit_price)", formula_plain: "Units sold multiplied by average unit price (P×Q)", upstream_metrics: "Units,Unit Price", formula_type: "DRIVER" },
  { id: 3, metric_name: "Gross Profit", account_code: "GROSS_PROFIT", formula_sql: "SUM(net_revenue) - SUM(cogs)", formula_plain: "Net Revenue minus Cost of Goods Sold", upstream_metrics: "Net Revenue,COGS", formula_type: "ROLLUP" },
  { id: 4, metric_name: "Gross Margin %", account_code: "GROSS_MARGIN_PCT", formula_sql: "SUM(gross_profit) / NULLIF(SUM(net_revenue),0) * 100", formula_plain: "Gross Profit as a percentage of Net Revenue", upstream_metrics: "Gross Profit,Net Revenue", formula_type: "DRIVER" },
  { id: 5, metric_name: "EBITDA", account_code: "EBITDA", formula_sql: "SUM(gross_profit) - SUM(opex)", formula_plain: "Gross Profit less total Operating Expenses", upstream_metrics: "Gross Profit,OpEx", formula_type: "ROLLUP" },
  { id: 6, metric_name: "EBIT", account_code: "EBIT", formula_sql: "SUM(ebitda) - SUM(depreciation)", formula_plain: "EBITDA minus Depreciation & Amortization", upstream_metrics: "EBITDA,Depreciation", formula_type: "ROLLUP" },
  { id: 7, metric_name: "COGS", account_code: "COGS", formula_sql: "SUM(unit_cost) * SUM(volume)", formula_plain: "Unit Cost multiplied by Volume (driver-based)", upstream_metrics: "Unit Cost,Volume", formula_type: "DRIVER" },
  { id: 8, metric_name: "OpEx", account_code: "OPEX", formula_sql: "SUM(cost_center_opex)", formula_plain: `Sum of ${CONFIG.opex.costCenters.length} cost centers (${CONFIG.opex.costCenters.map(c => c.label).join(", ")})`, upstream_metrics: CONFIG.opex.costCenters.map(c => c.label).join(","), formula_type: "ROLLUP" },
  { id: 9, metric_name: "Units", account_code: "UNITS", formula_sql: "-- Source: Transaction POS system", formula_plain: "Transaction count from point-of-sale (ERP actuals or manual forecast)", upstream_metrics: "", formula_type: "SOURCE" },
  { id: 10, metric_name: "Unit Price", account_code: "UNIT_PRICE", formula_sql: "-- Source: Pricing system / Manual input", formula_plain: `${CONFIG.pxq.priceLabel} (manual planning input)`, upstream_metrics: "", formula_type: "SOURCE" },
  { id: 11, metric_name: "Unit Cost", account_code: "UNIT_COST", formula_sql: "-- Source: Procurement contracts / Manual", formula_plain: "Supplier cost per unit from procurement contracts", upstream_metrics: "", formula_type: "SOURCE" },
  { id: 12, metric_name: "Volume", account_code: "VOLUME", formula_sql: "-- Source: Demand forecast / Revenue driver", formula_plain: "Expected units from demand sensing or revenue plan", upstream_metrics: "", formula_type: "SOURCE" },
  { id: 13, metric_name: "Salaries", account_code: "SALARIES", formula_sql: "SUM(headcount) * AVG(fully_loaded_cost)", formula_plain: "Headcount multiplied by fully loaded cost per FTE", upstream_metrics: "Headcount,FLC per FTE", formula_type: "DRIVER" },
  { id: 14, metric_name: "Depreciation", account_code: "DEPR", formula_sql: "SUM(gross_assets) / AVG(useful_life)", formula_plain: "Gross assets divided by weighted average useful life", upstream_metrics: "Gross Assets,Useful Life", formula_type: "DRIVER" },
  { id: 15, metric_name: "Discounts", account_code: "DISCOUNTS", formula_sql: "SUM(gross_revenue) * discount_rate", formula_plain: "Gross Revenue multiplied by discount rate percentage", upstream_metrics: "Gross Revenue,Discount Rate", formula_type: "DRIVER" },
];

// Node types for coloring
type NodeType = "source" | "manual" | "computed" | "selected";
function getNodeType(metric: string, selectedMetric: string): NodeType {
  if (metric === selectedMetric) return "selected";
  const entry = FORMULA_REGISTRY.find(f => f.metric_name === metric);
  if (!entry || entry.formula_type === "SOURCE") return "source";
  if (entry.upstream_metrics === "") return "manual";
  return "computed";
}

const NODE_STYLES: Record<NodeType, { bg: string; border: string; color: string }> = {
  source: { bg: "var(--bg-secondary)", border: "var(--accent)", color: "var(--text-primary)" },
  manual: { bg: "#FFF7ED", border: "var(--warning)", color: "var(--text-primary)" },
  computed: { bg: "var(--bg-card)", border: "var(--bg-card-border)", color: "var(--text-primary)" },
  selected: { bg: "var(--accent)", border: "var(--accent)", color: "#ffffff" },
};

// Build dependency tree (upstream chain)
function buildDependencyTree(metricName: string, depth: number = 0, visited: Set<string> = new Set()): { metric: string; depth: number; children: string[] }[] {
  if (visited.has(metricName) || depth > 5) return [];
  visited.add(metricName);
  const entry = FORMULA_REGISTRY.find(f => f.metric_name === metricName);
  const upstreams = entry?.upstream_metrics ? entry.upstream_metrics.split(",").map(s => s.trim()).filter(Boolean) : [];
  const nodes = [{ metric: metricName, depth, children: upstreams }];
  for (const up of upstreams) {
    nodes.push(...buildDependencyTree(up, depth + 1, visited));
  }
  return nodes;
}

function LineagePageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialMetric = searchParams.get("metric") || "EBIT";
  const [selectedMetric, setSelectedMetric] = useState(initialMetric);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [loadingExplain, setLoadingExplain] = useState(false);

  // Map metric names to account codes for Admin Agent navigation
  const metricToAccountCode: Record<string, string> = {
    "Net Revenue": "1000", "Gross Revenue": "1100", "Gross Profit": "2500",
    "EBITDA": "3500", "EBIT": "3600", "COGS": "2000", "OpEx": "3050",
    "Depreciation": "3400",
  };

  const formula = FORMULA_REGISTRY.find(f => f.metric_name === selectedMetric);
  const tree = useMemo(() => buildDependencyTree(selectedMetric), [selectedMetric]);

  // Position nodes in a left-to-right tree layout
  const maxDepth = Math.max(...tree.map(n => n.depth), 0);
  const depthGroups: Record<number, typeof tree> = {};
  tree.forEach(n => { if (!depthGroups[n.depth]) depthGroups[n.depth] = []; depthGroups[n.depth].push(n); });

  const NODE_W = 140;
  const NODE_H = 36;
  const H_GAP = 60;
  const V_GAP = 16;
  const graphWidth = (maxDepth + 1) * (NODE_W + H_GAP);
  const maxNodesInCol = Math.max(...Object.values(depthGroups).map(g => g.length));
  const graphHeight = Math.max(maxNodesInCol * (NODE_H + V_GAP) + 40, 200);

  // Compute positions
  const nodePositions: Record<string, { x: number; y: number }> = {};
  Object.entries(depthGroups).forEach(([d, nodes]) => {
    const depth = parseInt(d);
    const x = (maxDepth - depth) * (NODE_W + H_GAP) + 20;
    const totalH = nodes.length * NODE_H + (nodes.length - 1) * V_GAP;
    const startY = (graphHeight - totalH) / 2;
    nodes.forEach((n, i) => {
      nodePositions[n.metric] = { x, y: startY + i * (NODE_H + V_GAP) };
    });
  });

  const handleExplain = async () => {
    setLoadingExplain(true);
    try {
      if (IS_PAGES) return;
      const data = await apiFetch<any>("/api/lineage/explain", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ metric: selectedMetric }) });
      setExplanation(data?.explanation || "Cortex AI explanation would appear here in production (requires live Snowflake connection).");
    } catch { setExplanation("Cortex AI explanation would appear here in production (requires live Snowflake connection)."); }
    setLoadingExplain(false);
  };

  return (
    <div style={{ padding: "0", height: "calc(100vh - 60px)", overflow: "auto" }}>
      <div style={{ marginBottom: "var(--space-6)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <span style={{ background: "var(--accent)", color: "#fff", borderRadius: 20, padding: "2px 10px", fontSize: 11, fontWeight: 700 }}>Lineage</span>
        </div>
        <h2 style={{ font: "var(--font-heading)", color: "var(--text-primary)" }}>Calculation Lineage</h2>
        <p style={{ font: "var(--font-body)", color: "var(--text-secondary)", marginTop: 4 }}>Visual dependency graph from any metric back to source inputs. Right-click any grid cell to navigate here.</p>
        <div className="filter-bar"><DimensionSelectors /></div>
      </div>

      {/* Metric selector */}
      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-5)", marginBottom: "var(--space-6)", paddingLeft: 0 }}>
        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Metric:</span>
        <select value={selectedMetric} onChange={e => { setSelectedMetric(e.target.value); setExplanation(null); }} style={{ fontSize: 12, padding: "5px 10px", border: "1.5px solid var(--accent)", borderRadius: 6, background: "var(--bg-card)", color: "var(--accent)", fontWeight: 600, minWidth: 160 }}>
          {FORMULA_REGISTRY.map(f => <option key={f.id} value={f.metric_name}>{f.metric_name}</option>)}
        </select>
        {formula && (
          <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 3, background: formula.formula_type === "DRIVER" ? "rgba(30,95,160,0.1)" : formula.formula_type === "ROLLUP" ? "rgba(31,157,99,0.1)" : "rgba(107,114,128,0.1)", color: formula.formula_type === "DRIVER" ? "var(--accent)" : formula.formula_type === "ROLLUP" ? "var(--success)" : "var(--text-muted)", fontWeight: 600 }}>
            {formula.formula_type}
          </span>
        )}
      </div>

      {/* Two-column layout: graph + detail */}
      <div style={{ display: "grid", gridTemplateColumns: "60% 40%", gap: 16 }}>
        {/* Left: Dependency Graph */}
        <div style={{ border: "1px solid var(--bg-card-border)", borderRadius: 6, background: "var(--bg-card)", padding: 16, position: "relative", minHeight: graphHeight + 20, overflow: "auto" }}>
          <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 8, fontWeight: 600 }}>DEPENDENCY GRAPH</div>
          <svg width={graphWidth} height={graphHeight} style={{ position: "absolute", top: 40, left: 16, pointerEvents: "none" }}>
            {/* Draw connector lines */}
            {tree.map(node => {
              const fromPos = nodePositions[node.metric];
              if (!fromPos) return null;
              return node.children.map(child => {
                const toPos = nodePositions[child];
                if (!toPos) return null;
                return (
                  <line key={`${node.metric}-${child}`}
                    x1={fromPos.x} y1={fromPos.y + NODE_H / 2}
                    x2={toPos.x + NODE_W} y2={toPos.y + NODE_H / 2}
                    stroke="var(--bg-card-border)" strokeWidth={1.5} strokeDasharray={node.metric === selectedMetric ? "none" : "4 2"}
                  />
                );
              });
            })}
          </svg>
          {/* Draw nodes */}
          <div style={{ position: "relative", width: graphWidth, height: graphHeight }}>
            {tree.map(node => {
              const pos = nodePositions[node.metric];
              if (!pos) return null;
              const type = getNodeType(node.metric, selectedMetric);
              const style = NODE_STYLES[type];
              return (
                <div key={node.metric}
                  onClick={() => { setSelectedMetric(node.metric); setExplanation(null); }}
                  style={{
                    position: "absolute", left: pos.x, top: pos.y,
                    width: NODE_W, height: NODE_H,
                    background: style.bg, border: `1.5px solid ${style.border}`, borderRadius: 4,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 10, fontWeight: 600, color: style.color, cursor: "pointer",
                    transition: "all 0.15s",
                  }}
                >
                  {node.metric}
                </div>
              );
            })}
          </div>

          {/* Legend */}
          <div style={{ display: "flex", gap: 12, marginTop: 8, fontSize: 9, color: "var(--text-muted)" }}>
            <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: "var(--bg-secondary)", border: "1px solid var(--accent)", marginRight: 3, verticalAlign: "middle" }}></span>Source (ERP)</span>
            <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: "#FFF7ED", border: "1px solid var(--warning)", marginRight: 3, verticalAlign: "middle" }}></span>Manual Input</span>
            <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", marginRight: 3, verticalAlign: "middle" }}></span>Computed</span>
            <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: "var(--accent)", marginRight: 3, verticalAlign: "middle" }}></span>Selected</span>
          </div>
        </div>

        {/* Right: Formula Detail */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Formula card */}
          <div style={{ border: "1px solid var(--bg-card-border)", borderRadius: 6, background: "var(--bg-card)", padding: 16 }}>
            <div style={{ fontSize: 10, color: "var(--text-muted)", fontWeight: 600, marginBottom: 8 }}>FORMULA DETAIL</div>
            {formula ? (
              <>
                <p style={{ fontSize: 14, color: "var(--text-primary)", fontWeight: 500, marginBottom: 8 }}>{formula.formula_plain}</p>
                <pre style={{ background: "var(--bg-secondary)", borderRadius: 4, padding: 12, fontSize: 12, color: "var(--text-muted)", fontFamily: "monospace", overflowX: "auto", whiteSpace: "pre-wrap", margin: 0 }}>
                  {formula.formula_sql}
                </pre>
                <div style={{ marginTop: 10, display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {formula.upstream_metrics.split(",").filter(Boolean).map(m => (
                    <span key={m} onClick={() => { setSelectedMetric(m.trim()); setExplanation(null); }} style={{ padding: "3px 8px", borderRadius: 4, background: "var(--bg-secondary)", border: "1px solid var(--bg-card-border)", fontSize: 11, color: "var(--text-secondary)", cursor: "pointer" }}>{m.trim()}</span>
                  ))}
                </div>
              </>
            ) : (
              <p style={{ fontSize: 12, color: "var(--text-muted)" }}>Select a metric to see its formula.</p>
            )}
          </div>

          {/* Cortex AI Explain button */}
          <div style={{ border: "1px solid var(--accent)", borderRadius: 6, background: "rgba(30,95,160,0.03)", padding: 16 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: "var(--accent)" }}>Cortex AI — Formula Explainer</span>
              <button onClick={handleExplain} disabled={loadingExplain} style={{ padding: "5px 12px", fontSize: 11, fontWeight: 600, border: "none", borderRadius: 4, background: "var(--accent)", color: "#fff", cursor: loadingExplain ? "wait" : "pointer" }}>
                {loadingExplain ? "Generating..." : "Explain to Chief Financial Officer"}
              </button>
            </div>
            {explanation && (
              <p style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.6, margin: 0 }}>{explanation}</p>
            )}
          </div>

          {/* Edit in Admin Agent */}
          {metricToAccountCode[selectedMetric] && (
            <div style={{ border: "1px solid var(--success)", borderRadius: 6, background: "rgba(31,157,99,0.03)", padding: 12 }}>
              <button
                onClick={() => router.push(`/admin-calc?account=${metricToAccountCode[selectedMetric]}`)}
                style={{ width: "100%", padding: "8px 12px", fontSize: 11, fontWeight: 600, border: "none", borderRadius: 4, background: "var(--success)", color: "#fff", cursor: "pointer" }}
              >
                Edit Logic in Admin Agent →
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LineagePage() {
  return <Suspense><LineagePageInner /></Suspense>;
}
