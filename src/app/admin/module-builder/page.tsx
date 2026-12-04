"use client";
import { useState } from "react";

interface ModuleComponent {
  id: string;
  type: string;
  x: number;
  y: number;
  w: number;
  h: number;
  props: Record<string, unknown>;
}

const COMPONENT_PALETTE = [
  { type: "KpiCard", label: "KPI Card", icon: "📊", defaultW: 3, defaultH: 1 },
  { type: "TimePlanningGrid", label: "Planning Grid", icon: "📋", defaultW: 12, defaultH: 4 },
  { type: "ChartCard", label: "Chart Card", icon: "📈", defaultW: 6, defaultH: 3 },
  { type: "MultiChart", label: "Multi Chart", icon: "📉", defaultW: 6, defaultH: 3 },
  { type: "WaterfallChart", label: "Waterfall", icon: "🏗️", defaultW: 6, defaultH: 3 },
  { type: "DrillDownPanel", label: "Drill Down", icon: "🔍", defaultW: 4, defaultH: 3 },
  { type: "ReportShell", label: "Report Shell", icon: "📄", defaultW: 12, defaultH: 6 },
  { type: "DriverGrid", label: "Driver Grid", icon: "⚙️", defaultW: 6, defaultH: 3 },
];

export default function ModuleBuilderPage() {
  const [moduleName, setModuleName] = useState("");
  const [moduleIcon, setModuleIcon] = useState("layout-dashboard");
  const [moduleDesc, setModuleDesc] = useState("");
  const [components, setComponents] = useState<ModuleComponent[]>([]);
  const [selectedComp, setSelectedComp] = useState<string | null>(null);

  const addComponent = (type: string) => {
    const palette = COMPONENT_PALETTE.find(p => p.type === type);
    if (!palette) return;
    const id = `${type}_${Date.now()}`;
    setComponents(prev => [...prev, {
      id, type, x: 0, y: prev.length * 2, w: palette.defaultW, h: palette.defaultH, props: {},
    }]);
    setSelectedComp(id);
  };

  const removeComponent = (id: string) => {
    setComponents(prev => prev.filter(c => c.id !== id));
    if (selectedComp === id) setSelectedComp(null);
  };

  const handleSave = async () => {
    if (!moduleName) { alert("Module name is required"); return; }
    const layout = { components: components.map(c => ({ type: c.type, x: c.x, y: c.y, w: c.w, h: c.h, props: c.props })) };
    try {
      const { apiFetch } = await import("@/lib/api-fetch");
      await apiFetch("/api/modules/custom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moduleName, icon: moduleIcon, description: moduleDesc, layout }),
      });
      alert("Module saved successfully");
    } catch (e: any) { alert(e.message); }
  };

  const selected = components.find(c => c.id === selectedComp);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h1 style={{ font: "var(--font-heading)", color: "var(--text-primary)", margin: 0 }}>Module Builder</h1>
          <p style={{ font: "var(--font-body)", color: "var(--text-muted)", marginTop: 4 }}>
            Create custom planning pages from the component library. Drag components to build your layout.
          </p>
        </div>
        <button onClick={handleSave} style={{ background: "#1E5FA0", color: "#fff", border: "none", borderRadius: 6, padding: "8px 20px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
          Save Module
        </button>
      </div>

      {/* Module metadata */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 2fr", gap: 12 }}>
          <div>
            <label style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", display: "block", marginBottom: 4 }}>Module Name</label>
            <input value={moduleName} onChange={(e) => setModuleName(e.target.value)} placeholder="Revenue Deep Dive"
              style={{ width: "100%", padding: "6px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4 }} />
          </div>
          <div>
            <label style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", display: "block", marginBottom: 4 }}>Icon (Lucide)</label>
            <input value={moduleIcon} onChange={(e) => setModuleIcon(e.target.value)} placeholder="layout-dashboard"
              style={{ width: "100%", padding: "6px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4 }} />
          </div>
          <div>
            <label style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", display: "block", marginBottom: 4 }}>Description</label>
            <input value={moduleDesc} onChange={(e) => setModuleDesc(e.target.value)} placeholder="Detailed revenue analysis by product and region"
              style={{ width: "100%", padding: "6px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4 }} />
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "200px 1fr 250px", gap: 16 }}>
        {/* Component Palette */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 12 }}>
          <div style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 8 }}>Components</div>
          {COMPONENT_PALETTE.map(p => (
            <button key={p.type} onClick={() => addComponent(p.type)} style={{
              display: "flex", alignItems: "center", gap: 8, width: "100%", padding: "6px 8px", borderRadius: 4,
              border: "1px solid var(--bg-card-border)", background: "white", cursor: "pointer", marginBottom: 4, fontSize: 11,
            }}>
              <span>{p.icon}</span> <span>{p.label}</span>
            </button>
          ))}
        </div>

        {/* Canvas */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 16, minHeight: 400 }}>
          <div style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 8 }}>
            Layout ({components.length} component{components.length !== 1 ? "s" : ""})
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gap: 4, minHeight: 300 }}>
            {components.length === 0 ? (
              <div style={{ gridColumn: "1 / -1", padding: 40, textAlign: "center", color: "var(--text-muted)", fontSize: 12, border: "2px dashed var(--bg-card-border)", borderRadius: 8 }}>
                Click components on the left to add them to the canvas.
              </div>
            ) : (
              components.map(c => {
                const palette = COMPONENT_PALETTE.find(p => p.type === c.type);
                return (
                  <div key={c.id} onClick={() => setSelectedComp(c.id)} style={{
                    gridColumn: `span ${c.w}`, padding: "8px", borderRadius: 4, cursor: "pointer",
                    border: selectedComp === c.id ? "2px solid #1E5FA0" : "1px solid var(--bg-card-border)",
                    background: selectedComp === c.id ? "#eff6ff" : "white", position: "relative",
                  }}>
                    <div style={{ fontSize: 10, fontWeight: 600 }}>{palette?.icon} {palette?.label}</div>
                    <div style={{ fontSize: 9, color: "var(--text-muted)" }}>{c.w}×{c.h}</div>
                    <button onClick={(e) => { e.stopPropagation(); removeComponent(c.id); }}
                      style={{ position: "absolute", top: 2, right: 4, background: "none", border: "none", cursor: "pointer", fontSize: 12, color: "var(--text-muted)" }}>×</button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Properties Panel */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 12 }}>
          <div style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 8 }}>Properties</div>
          {selected ? (
            <div style={{ fontSize: 12 }}>
              <div style={{ marginBottom: 8 }}><strong>Type:</strong> {selected.type}</div>
              <div style={{ marginBottom: 8 }}>
                <label style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)" }}>Width (cols)</label>
                <input type="number" min={1} max={12} value={selected.w}
                  onChange={(e) => setComponents(prev => prev.map(c => c.id === selected.id ? { ...c, w: parseInt(e.target.value) || 1 } : c))}
                  style={{ width: "100%", padding: "4px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4 }} />
              </div>
              <div style={{ marginBottom: 8 }}>
                <label style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)" }}>Height (rows)</label>
                <input type="number" min={1} max={12} value={selected.h}
                  onChange={(e) => setComponents(prev => prev.map(c => c.id === selected.id ? { ...c, h: parseInt(e.target.value) || 1 } : c))}
                  style={{ width: "100%", padding: "4px 8px", fontSize: 12, border: "1px solid var(--bg-card-border)", borderRadius: 4 }} />
              </div>
            </div>
          ) : (
            <div style={{ padding: 12, textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>Select a component.</div>
          )}
        </div>
      </div>
    </div>
  );
}
