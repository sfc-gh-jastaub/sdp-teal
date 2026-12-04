"use client";
// SNOWCANVAS home: persona starter canvases, saved canvases and Prompt-to-Canvas.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, IS_PAGES } from "@/lib/api-fetch";

type Item = { id: string; name: string; persona?: string; frames: number; saved: boolean; updatedAt?: string };
// Literal URLs so the static Pages build snapshots each persona canvas with its live data.
export const PERSONA_CANVAS_URLS = [
  "/api/snowcanvas/canvas?id=cfo&data=1", "/api/snowcanvas/canvas?id=coo&data=1", "/api/snowcanvas/canvas?id=cco&data=1",
  "/api/snowcanvas/canvas?id=chro&data=1", "/api/snowcanvas/canvas?id=cmo&data=1",
];
const PROMPTS = [
  "Build me a Q4 margin review by business line with a price/volume bridge",
  "CFO landing review: will we hit FY2026 EBIT, scenarios and what drives the gap",
  "COO cost-to-serve canvas: cost of sales by business line with a Q4 cost driver",
];

export function CanvasLibrary() {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]), [q, setQ] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const load = () => apiFetch<Item[]>("/api/snowcanvas/canvas").then(r => setItems((r || []).filter(i => !IS_PAGES || !i.saved || PERSONA_CANVAS_URLS.some(u => u.includes(`id=${i.id}&`)))));
  useEffect(() => { load(); }, []);
  const open = (id: string) => router.push(`/reports/snowcanvas/canvas?id=${encodeURIComponent(id)}`);
  const build = async (p: string) => {
    if (!p.trim() || busy) return;
    setBusy(true); setErr("");
    const r = await apiFetch<{ id: string }>("/api/snowcanvas/prompt", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: p }) });
    setBusy(false);
    if (r?.id) open(r.id); else setErr(IS_PAGES ? "Prompt-to-Canvas runs Cortex live on the Snowflake app." : "Cortex could not build a canvas — try rephrasing.");
  };
  const del = async (id: string) => { if (!confirm("Delete this canvas from Snowflake?")) return; await apiFetch(`/api/snowcanvas/canvas?id=${id}`, { method: "DELETE" }); load(); };
  return (
    <section className="sc-lib">
      <div className="sc-lib-h"><h2>Canvases</h2><span>Live frames on governed data in place · write-back · Cortex explains every number</span></div>
      <div className="sc-prompt" style={{ marginTop: 12 }}>
        <textarea rows={2} value={q} onChange={e => setQ(e.target.value)} placeholder="Prompt-to-Canvas: describe the review you need — Cortex Analyst grounds it on the finance semantic view and lays out live frames."
          onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) build(q); }} />
        <div className="sc-prompt-f">
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{PROMPTS.map(p => <button key={p} className="sc-chip" onClick={() => { setQ(p); build(p); }} disabled={busy}>{p}</button>)}</div>
          <button className="sc-go" disabled={busy || !q.trim()} onClick={() => build(q)}>{busy ? "Cortex is laying out frames…" : "Build canvas"}</button>
        </div>
      </div>
      {err && <div className="sc-err">{err}</div>}
      <div className="sc-grid">{items.map(i => (
        <div key={i.id} className="sc-tile" onClick={() => open(i.id)}>
          <div className="sc-thumb bg-network"><div className="sc-cv-mini">{Array.from({ length: Math.min(8, i.frames) }, (_, k) => <i key={k} className={k < 4 ? "k" : ""} />)}</div>
            <div className="sc-thumb-t">{i.name}</div><div className="sc-thumb-m">{i.persona ? `${i.persona} · ` : ""}{i.frames} live frames</div></div>
          <div className="sc-tile-b"><div className="sc-tile-f"><span>{i.saved ? "Saved in Snowflake" : "Persona starter"}</span>
            {i.saved && !IS_PAGES && <button onClick={e => { e.stopPropagation(); del(i.id); }}>Delete</button>}</div></div>
        </div>))}</div>
    </section>
  );
}
