"use client";
// SNOWCANVAS editor — a free-form canvas of live frames on the 12-column snap grid.
// Frames query the CANVAS secure views in place; drivers/grids write back as audited overrides
// and every linked frame recalculates. Cortex: Prompt-to-Canvas, "Why?" and narrative drafts.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiFetch, IS_PAGES } from "@/lib/api-fetch";
import { Canvas, Frame, FrameType, FRAME_TYPES, MEASURES, DIMS, VERSIONS, Measure, Dim, sanitizeFrame, uid } from "@/lib/snowcanvas/frames";
import { FrameBody } from "@/components/snowcanvas/frame-views";
import { CANVAS_CSS } from "@/components/snowcanvas/canvas-css";
import { emit } from "@/lib/collab/store";

const ROW = 40, GAP = 12, HEAD = 38;
type Data = Record<string, { data: any; sql: string }>;
type Comment = { id: string; frameId: string; user: string; text: string; createdAt: string; resolved: boolean };
type Members = { entities: string[]; businessLines: string[] };
type Sel = Record<string, { dim: string; key: string }>;

const overlaps = (a: Frame, b: Frame) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** Keep the moved frame where it was dropped and push colliding frames down (no overlaps). */
function settle(frames: Frame[], movedId?: string): Frame[] {
  const order = [...frames].sort((a, b) => (a.id === movedId ? -1 : b.id === movedId ? 1 : a.y - b.y || a.x - b.x));
  const placed: Frame[] = [];
  for (const f0 of order) { const f = { ...f0 }; while (placed.some(p => overlaps(p, f))) f.y += 1; placed.push(f); }
  return frames.map(f => placed.find(p => p.id === f.id)!);
}

function Editor() {
  const sp = useSearchParams(), router = useRouter();
  const id = sp.get("id") || "cfo";
  const [cv, setCv] = useState<Canvas | null>(null);
  const [data, setData] = useState<Data>({});
  const [members, setMembers] = useState<Members>({ entities: [], businessLines: [] });
  const [err, setErr] = useState(""), [ms, setMs] = useState<number | null>(null);
  const [scenario, setScenario] = useState<"base" | "up" | "down">("base");
  const [sel, setSel] = useState<Sel>({});
  const [cfg, setCfg] = useState<string | null>(null);
  const [why, setWhy] = useState<{ frame: Frame; text?: string; grounded?: boolean; bad?: string[]; sql?: string; loading: boolean } | null>(null);
  const [cm, setCm] = useState<string | null>(null), [comments, setComments] = useState<Comment[]>([]);
  const [present, setPresent] = useState<number | null>(null);
  const [palette, setPalette] = useState(false), [saved, setSaved] = useState<"saved" | "saving" | "dirty">("saved");
  const [drafting, setDrafting] = useState<string | null>(null), [toast, setToast] = useState("");
  const grid = useRef<HTMLDivElement>(null);
  const readOnly = IS_PAGES;

  // ── load ──
  useEffect(() => {
    let live = true; setErr("");
    apiFetch<any>(`/api/snowcanvas/canvas?id=${encodeURIComponent(id)}&data=1`).then(r => {
      if (!live) return;
      if (!r?.canvas) { setErr(IS_PAGES ? "This canvas is not part of the static demo — open a persona canvas." : "Canvas not found"); return; }
      setCv(r.canvas); setData(r.data || {}); setMembers(r.members || { entities: [], businessLines: [] }); setMs(r.ms ?? null);
    });
    if (!IS_PAGES) apiFetch<Comment[]>(`/api/snowcanvas/comments?canvas=${encodeURIComponent(id)}`).then(c => live && setComments(c || []));
    return () => { live = false; };
  }, [id]);

  // ── data ──
  const fetchFrame = useCallback(async (f: Frame, s = scenario, filt?: { dim: string; key: string }) => {
    if (IS_PAGES) return;
    const frame = filt ? { ...f, config: { ...f.config, [filt.dim === "entity" ? "entity" : "businessLine"]: filt.key } } : f;
    const r = await apiFetch<{ data: any; sql: string }>("/api/snowcanvas/frame", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ frame, scenario: s, versionId: cv?.versionId }) });
    if (r) setData(d => ({ ...d, [f.id]: r }));
  }, [scenario, cv?.versionId]);
  const refreshAll = useCallback(async (s = scenario, frames = cv?.frames || []) => {
    const t0 = performance.now();
    await Promise.all(frames.filter(f => f.type !== "NARRATIVE").map(f => fetchFrame(f, s, sel[f.id])));
    setMs(Math.round(performance.now() - t0));
  }, [fetchFrame, scenario, cv?.frames, sel]);

  // ── persistence (debounced autosave) ──
  const saveT = useRef<any>(null);
  const update = (fn: (c: Canvas) => Canvas) => setCv(c => {
    if (!c) return c; const n = fn(c);
    if (!readOnly) { setSaved("dirty"); clearTimeout(saveT.current); saveT.current = setTimeout(() => save(n), 1200); }
    return n;
  });
  const save = async (c: Canvas) => {
    setSaved("saving");
    await apiFetch("/api/snowcanvas/canvas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ canvas: c }) });
    setSaved("saved");
  };
  const setFrame = (fid: string, patch: Partial<Frame>, refetch = false) => {
    update(c => ({ ...c, frames: c.frames.map(f => f.id === fid ? { ...f, ...patch, config: { ...f.config, ...(patch.config || {}) } } : f) }));
    if (refetch) { const f = cv!.frames.find(x => x.id === fid)!; fetchFrame({ ...f, ...patch, config: { ...f.config, ...(patch.config || {}) } }); }
  };

  // ── write-back: override → recalc → refresh every linked (data) frame ──
  const write = (f: Frame) => async (body: Record<string, unknown>) => {
    const t0 = performance.now();
    const r = await apiFetch<any>("/api/snowcanvas/writeback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ frame: f, ...body }) });
    if (!r) { setToast("Write-back failed"); return false; }
    await refreshAll();
    setToast(`${body.undo ? "Override undone" : "Override saved"} · audited in FACT_OVERRIDE · recalculated in ${((performance.now() - t0) / 1000).toFixed(1)}s`);
    return true;
  };

  // ── FILTER links: click a member in a source frame → filter linked targets ──
  const onSelect = (src: Frame) => (dim: string, key: string) => {
    const targets = (cv?.links || []).filter(l => l.source === src.id && l.type === "FILTER").map(l => l.target);
    if (!targets.length) { setToast("Link this frame to others (⚙ → Filter on click) to cross-filter"); return; }
    const next = { ...sel }; targets.forEach(t => { next[t] = { dim, key }; }); setSel(next);
    cv!.frames.filter(f => targets.includes(f.id)).forEach(f => fetchFrame(f, scenario, { dim, key }));
  };
  const clearSel = (fid: string) => { const n = { ...sel }; delete n[fid]; setSel(n); const f = cv!.frames.find(x => x.id === fid); if (f) fetchFrame(f); };

  // ── drag / resize on the snap grid ──
  const start = (f: Frame, mode: string) => (e: React.PointerEvent) => {
    if (readOnly || e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const g = grid.current!.getBoundingClientRect(), col = (g.width - GAP * 11) / 12;
    const sx = e.clientX, sy = e.clientY, o = { ...f };
    document.body.classList.add("scv-dragging");
    const move = (ev: PointerEvent) => {
      const dc = Math.round((ev.clientX - sx) / (col + GAP)), dr = Math.round((ev.clientY - sy) / (ROW + GAP));
      let { x, y, w, h } = o;
      if (mode === "move") { x = o.x + dc; y = o.y + dr; }
      if (mode.includes("e")) w = o.w + dc;
      if (mode.includes("s")) h = o.h + dr;
      if (mode.includes("w")) { x = o.x + dc; w = o.w - dc; }
      if (mode.includes("n")) { y = o.y + dr; h = o.h - dr; }
      w = Math.max(2, Math.min(12, w)); h = Math.max(3, Math.min(24, h)); x = Math.max(0, Math.min(12 - w, x)); y = Math.max(0, y);
      setCv(c => c && ({ ...c, frames: c.frames.map(z => z.id === f.id ? { ...z, x, y, w, h } : z) }));
    };
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
      document.body.classList.remove("scv-dragging");
      update(c => ({ ...c, frames: settle(c.frames, f.id) }));
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };

  const addFrame = (type: FrameType) => {
    setPalette(false);
    const maxY = Math.max(0, ...(cv?.frames || []).map(f => f.y + f.h));
    const f = sanitizeFrame({ id: uid(), type, title: FRAME_TYPES[type].label, x: 0, y: maxY, config: {} })!;
    update(c => ({ ...c, frames: [...c.frames, f] })); fetchFrame(f);
  };
  const delFrame = (fid: string) => update(c => ({ ...c, frames: c.frames.filter(f => f.id !== fid), links: c.links.filter(l => l.source !== fid && l.target !== fid) }));
  const toggleLink = (src: string, tgt: string) => update(c => {
    const has = c.links.some(l => l.source === src && l.target === tgt && l.type === "FILTER");
    return { ...c, links: has ? c.links.filter(l => !(l.source === src && l.target === tgt && l.type === "FILTER")) : [...c.links, { source: src, target: tgt, type: "FILTER" }] };
  });

  // ── Cortex ──
  const askWhy = async (f: Frame) => {
    setWhy({ frame: f, loading: true });
    const r = await apiFetch<any>("/api/snowcanvas/why", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ frame: f, mode: "why" }) });
    setWhy({ frame: f, loading: false, text: r?.text || (IS_PAGES ? "“Why?” runs Cortex live on the Snowflake app." : "Cortex did not answer — try again."), grounded: r?.grounded, bad: r?.ungrounded, sql: r?.sql || data[f.id]?.sql });
  };
  const draft = async (f: Frame) => {
    setDrafting(f.id);
    const context = (cv?.frames || []).filter(x => ["KPI", "SCENARIO_COMPARE", "AI_INSIGHT"].includes(x.type)).slice(0, 6);
    const r = await apiFetch<any>("/api/snowcanvas/why", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ frame: { ...f, config: { ...f.config, measure: "ebit" } }, mode: "narrative", context }) });
    setDrafting(null);
    if (r?.text) { setFrame(f.id, { config: { text: r.text } }); setData(d => ({ ...d, [f.id]: { data: { text: r.text }, sql: "" } })); if (!r.grounded) setToast(`Check figures: ${r.ungrounded.join(", ")}`); }
  };
  const addComment = async (fid: string, text: string) => {
    if (!text.trim()) return;
    await apiFetch("/api/snowcanvas/comments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ frameId: fid, text }) });
    if (saved !== "saved" && cv) await save(cv); // comments need the frame row
    setComments((await apiFetch<Comment[]>(`/api/snowcanvas/comments?canvas=${encodeURIComponent(id)}`)) || []);
  };
  const resolve = async (c: Comment) => {
    await apiFetch("/api/snowcanvas/comments", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: c.id, resolved: !c.resolved }) });
    setComments(cs => cs.map(x => x.id === c.id ? { ...x, resolved: !x.resolved } : x));
  };

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 5000); return () => clearTimeout(t); }, [toast]);
  useEffect(() => {
    if (present == null) return;
    const k = (e: KeyboardEvent) => { const n = cv?.frames.length || 1;
      if (e.key === "Escape") setPresent(null); else if (["ArrowRight", " "].includes(e.key)) setPresent(p => Math.min(n - 1, (p ?? 0) + 1)); else if (e.key === "ArrowLeft") setPresent(p => Math.max(0, (p ?? 0) - 1)); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [present, cv?.frames.length]);

  const rows = useMemo(() => Math.max(12, ...(cv?.frames || []).map(f => f.y + f.h)) + 2, [cv?.frames]);
  const openCount = (fid: string) => comments.filter(c => c.frameId === fid && !c.resolved).length;
  if (err) return <div className="scv"><style>{CANVAS_CSS}</style><div className="scv-empty" style={{ padding: 60 }}>{err} <button className="scv-btn" onClick={() => router.push("/reports/snowcanvas")}>Back to SnowCanvas</button></div></div>;
  if (!cv) return <div className="scv"><style>{CANVAS_CSS}</style><div className="scv-empty" style={{ padding: 60 }}>Reading live frames from Snowflake…</div></div>;
  const pxH = (f: Frame) => f.h * ROW + (f.h - 1) * GAP - HEAD - 20;
  const ordered = [...cv.frames].sort((a, b) => a.y - b.y || a.x - b.x);

  return (
    <div className="scv">
      <style>{CANVAS_CSS}</style>
      <div className="scv-bar">
        <button className="scv-btn ghost" onClick={() => router.push("/reports/snowcanvas")} title="Back to SnowCanvas">←</button>
        <input className="scv-name" value={cv.name} readOnly={readOnly} onChange={e => update(c => ({ ...c, name: e.target.value }))} />
        {cv.persona && <span className="scv-badge">{cv.persona}</span>}
        <span className="scv-live" title="Frames query the CANVAS secure views in place — no copies">● Live on Snowflake{ms != null ? ` · ${(ms / 1000).toFixed(1)}s` : ""}</span>
        <div className="scv-sp" />
        <div className="scv-seg" title="Plan version for the Sankey frame">{[3, 2].map(v => <button key={v} className={cv.versionId === v ? "on" : ""} onClick={() => { update(c => ({ ...c, versionId: v })); setTimeout(() => refreshAll(), 0); }} disabled={readOnly}>{VERSIONS[v]}</button>)}</div>
        <div className="scv-seg" title="Q4 volume scenario from ML.FORECAST (P10 / P50 / P90)">{(["down", "base", "up"] as const).map(s => <button key={s} className={scenario === s ? "on" : ""} disabled={readOnly} onClick={() => { setScenario(s); refreshAll(s); }}>{s === "base" ? "Base" : s === "up" ? "Up · ML P90" : "Down · ML P10"}</button>)}</div>
        {!readOnly && <div className="scv-pal-w"><button className="scv-btn" onClick={() => setPalette(x => !x)}>＋ Frame</button>
          {palette && <div className="scv-pal">{(Object.keys(FRAME_TYPES) as FrameType[]).map(t => <button key={t} onClick={() => addFrame(t)}><b>{FRAME_TYPES[t].label}</b><span>{FRAME_TYPES[t].hint}</span></button>)}</div>}</div>}
        <button className="scv-btn primary" onClick={() => setPresent(0)}>▶ Present</button>
        <span className="scv-saved">{readOnly ? "Read-only demo" : saved === "saved" ? "Saved to Snowflake" : saved === "saving" ? "Saving…" : "Unsaved"}</span>
      </div>

      <div ref={grid} className="scv-canvas" style={{ gridTemplateRows: `repeat(${rows}, ${ROW}px)` }}>
        {cv.frames.map(f => {
          const d = data[f.id]?.data, s = sel[f.id];
          return (
            <section key={f.id} className={`scv-frame t-${f.type.toLowerCase()}`} style={{ gridColumn: `${f.x + 1} / span ${f.w}`, gridRow: `${f.y + 1} / span ${f.h}` }}>
              <header onPointerDown={start(f, "move")}>
                <input value={f.title} readOnly={readOnly} onPointerDown={e => e.stopPropagation()} onChange={e => setFrame(f.id, { title: e.target.value })} />
                {s && <button className="scv-filt" onPointerDown={e => e.stopPropagation()} onClick={() => clearSel(f.id)} title="Clear cross-filter">{s.key} ✕</button>}
                <div className={`scv-tools ${openCount(f.id) ? "has-cm" : ""}`} onPointerDown={e => e.stopPropagation()}>
                  {f.type !== "NARRATIVE" && <button onClick={() => askWhy(f)} title="Why? — Cortex explains this number from its query and lineage">Why?</button>}
                  <button onClick={() => setCm(f.id)} title="Comments">💬{openCount(f.id) ? <sup>{openCount(f.id)}</sup> : null}</button>
                  {!readOnly && <button onClick={() => setCfg(cfg === f.id ? null : f.id)} title="Configure">⚙</button>}
                  {!readOnly && <button onClick={() => delFrame(f.id)} title="Remove frame">🗑</button>}
                </div>
              </header>
              <div className="scv-body">
                <FrameBody frame={f} data={d} height={pxH(f)} onWrite={write(f)} onSelect={onSelect(f)} readOnly={readOnly}
                  onText={t => setFrame(f.id, { config: { text: t } })} onDraft={() => draft(f)} drafting={drafting === f.id} />
              </div>
              {cfg === f.id && <Config f={f} frames={cv.frames} links={cv.links} members={members} onClose={() => setCfg(null)}
                onChange={(patch, refetch) => setFrame(f.id, patch, refetch)} onLink={t => toggleLink(f.id, t)} />}
              {!readOnly && ["n", "s", "e", "w", "ne", "nw", "se", "sw"].map(h => <i key={h} className={`scv-h h-${h}`} onPointerDown={start(f, h)} />)}
            </section>
          );
        })}
      </div>

      {why && <aside className="scv-drawer">
        <div className="scv-drawer-h"><b>Why? · {why.frame.title}</b><button onClick={() => setWhy(null)}>✕</button></div>
        {why.loading ? <div className="scv-empty">Cortex is reading the frame query, calc chain and GL actuals…</div> : <>
          <div className="scv-why">{why.text}</div>
          <div className={`scv-ground ${why.grounded ? "pos" : "neg"}`}>{why.grounded ? "✓ Every figure traced to the frame query, calc chain or GL actuals" : why.grounded === false ? `⚠ Not found in sources: ${why.bad?.join(", ")}` : ""}</div>
          {why.sql && <details><summary>Frame query (CANVAS secure views)</summary><pre>{why.sql}</pre></details>}
        </>}
      </aside>}

      {cm && <aside className="scv-drawer">
        <div className="scv-drawer-h"><b>Comments · {cv.frames.find(f => f.id === cm)?.title}</b><button onClick={() => setCm(null)}>✕</button></div>
        <div className="scv-cm">{comments.filter(c => c.frameId === cm).map(c => (
          <div key={c.id} className={c.resolved ? "res" : ""}><div><b>{c.user}</b> <span>{String(c.createdAt).slice(0, 16).replace("T", " ")}</span></div><p>{c.text}</p>
            {!readOnly && <button onClick={() => resolve(c)}>{c.resolved ? "Reopen" : "Resolve"}</button>}
            {!readOnly && <button onClick={() => emit({ type: "share", severity: "info", source: c.user, title: `Comment on ${id.toUpperCase()} canvas`, summary: c.text, link: `/reports/snowcanvas/canvas?id=${encodeURIComponent(id)}` })}>Share to channel</button>}</div>))}
          {!comments.some(c => c.frameId === cm) && <div className="scv-empty">No comments yet.</div>}</div>
        {!readOnly ? <form className="scv-cm-f" onSubmit={e => { e.preventDefault(); const t = (e.currentTarget.elements.namedItem("t") as HTMLInputElement); addComment(cm, t.value); t.value = ""; }}>
          <input name="t" placeholder="Add a variance comment…" /><button>Post</button></form> : <div className="scv-note">Comments are stored in CANVAS.FACT_FRAME_COMMENT on the Snowflake app.</div>}
      </aside>}

      {present != null && (() => { const f = ordered[present]; return (
        <div className="scv-present">
          <div className="scv-present-h"><span>{cv.name}</span><b>{present + 1} / {ordered.length}</b></div>
          <h2>{f.title}</h2>
          <div className="scv-present-b"><FrameBody frame={f} data={data[f.id]?.data} height={Math.round(window.innerHeight * 0.6)} onWrite={write(f)} onSelect={() => {}} readOnly onText={() => {}} onDraft={() => {}} drafting={false} /></div>
          {comments.filter(c => c.frameId === f.id && !c.resolved).slice(0, 2).map(c => <div key={c.id} className="scv-present-c"><b>{c.user}</b> {c.text}</div>)}
          <div className="scv-present-f"><button onClick={() => setPresent(Math.max(0, present - 1))}>← Prev</button><button onClick={() => setPresent(null)}>Exit (Esc)</button><button onClick={() => setPresent(Math.min(ordered.length - 1, present + 1))}>Next →</button></div>
        </div>); })()}

      {toast && <div className="scv-toast">{toast}</div>}
    </div>
  );
}

function Config({ f, frames, links, members, onClose, onChange, onLink }: { f: Frame; frames: Frame[]; links: Canvas["links"]; members: Members; onClose: () => void;
  onChange: (p: Partial<Frame>, refetch?: boolean) => void; onLink: (target: string) => void }) {
  const c = f.config, set = (k: string, v: any) => onChange({ config: { [k]: v === "" ? undefined : v } }, true);
  const has = (k: string) => ({ KPI: ["measure", "entity", "businessLine"], CHART: ["measure", "dim", "versions", "chart", "entity", "businessLine"], GRID: ["measure", "dim", "entity", "businessLine"],
    DRIVER_INPUT: ["measure", "entity", "businessLine"], SCENARIO_COMPARE: ["entity", "businessLine"], SANKEY: ["entity", "businessLine"], AI_INSIGHT: ["measure", "entity"], NARRATIVE: [] } as Record<string, string[]>)[f.type].includes(k);
  const ms = (f.type === "DRIVER_INPUT" || f.type === "GRID" ? ["revenue", "cogs", "opex"] : Object.keys(MEASURES)) as Measure[];
  return (
    <div className="scv-cfg" onPointerDown={e => e.stopPropagation()}>
      <div className="scv-cfg-h"><b>{FRAME_TYPES[f.type].label}</b><button onClick={onClose}>✕</button></div>
      {has("measure") && <label>Measure<select value={c.measure} onChange={e => set("measure", e.target.value)}>{ms.map(m => <option key={m} value={m}>{MEASURES[m].label}</option>)}</select></label>}
      {has("dim") && <label>By<select value={c.dim} onChange={e => set("dim", e.target.value)}>{(Object.keys(DIMS) as Dim[]).filter(d => f.type !== "GRID" || ["entity", "business_line"].includes(d)).map(d => <option key={d} value={d}>{DIMS[d]}</option>)}</select></label>}
      {has("chart") && <label>Chart<select value={c.chart || ""} onChange={e => set("chart", e.target.value)}><option value="">Auto</option><option value="bar">Bar</option><option value="line">Line</option><option value="stacked">Stacked</option></select></label>}
      {has("versions") && <div className="scv-cfg-v">Versions {[1, 2, 3].map(v => <label key={v}><input type="checkbox" checked={(c.versions || [3, 2]).includes(v)}
        onChange={e => set("versions", e.target.checked ? [...(c.versions || [3, 2]), v] : (c.versions || [3, 2]).filter(x => x !== v))} />{VERSIONS[v]}</label>)}</div>}
      {has("entity") && <label>Legal entity<select value={c.entity || ""} onChange={e => set("entity", e.target.value)}><option value="">All</option>{members.entities.map(m => <option key={m}>{m}</option>)}</select></label>}
      {has("businessLine") && <label>Business line<select value={c.businessLine || ""} onChange={e => set("businessLine", e.target.value)}><option value="">All</option>{members.businessLines.map(m => <option key={m}>{m}</option>)}</select></label>}
      {(c.dim === "entity" || c.dim === "business_line") && <div className="scv-cfg-v">Filter on click →{frames.filter(x => x.id !== f.id && x.type !== "NARRATIVE").map(x =>
        <label key={x.id}><input type="checkbox" checked={links.some(l => l.source === f.id && l.target === x.id && l.type === "FILTER")} onChange={() => onLink(x.id)} />{x.title}</label>)}</div>}
    </div>
  );
}

export default function Page() { return <Suspense><Editor /></Suspense>; }
