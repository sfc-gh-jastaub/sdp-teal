"use client";
// Page layout for chart cards, without touching page code. Every card has a "unit": its
// highest ancestor that holds no other chart card. Saved per page (sdp.chartLayout.<path>):
//   order  – CSS order of units inside the same section
//   swaps  – cross-section moves (two units swap places in the DOM), replayed in sequence
//   span   – width in 12ths of the section; a resized section becomes a 12-column flex grid
//   hidden – deleted cards (restore from the Maintain menu)

export const LAYOUT_EVENT = "sdp-chart-layout";
export const SNAP_KEY = "sdp.chartSnap";
type Layout = { order: Record<string, number>; swaps: [string, string][]; span: Record<string, number>; hidden: string[] };

const key = () => `sdp.chartLayout.${typeof window === "undefined" ? "/" : window.location.pathname}`;
function read(): Layout {
  try { const l = JSON.parse(localStorage.getItem(key()) || "{}"); return { order: l.order || {}, swaps: l.swaps || [], span: l.span || {}, hidden: l.hidden || [] }; }
  catch { return { order: {}, swaps: [], span: {}, hidden: [] }; }
}
function write(l: Layout) { try { localStorage.setItem(key(), JSON.stringify(l)); } catch {} window.dispatchEvent(new Event(LAYOUT_EVENT)); }

export const snapOn = () => { try { return localStorage.getItem(SNAP_KEY) !== "0"; } catch { return true; } };
export const setSnap = (on: boolean) => { try { localStorage.setItem(SNAP_KEY, on ? "1" : "0"); } catch {} window.dispatchEvent(new Event(LAYOUT_EVENT)); };

const cardEl = (id: string) => document.querySelector(`[data-chart-id="${CSS.escape(id)}"]`) as HTMLElement | null;
const idOf = (el: Element) => (el as HTMLElement).dataset?.chartId || (el.querySelector("[data-chart-id]") as HTMLElement | null)?.dataset.chartId;

/** The element that moves/resizes: climb while the parent holds no other chart card. */
export function unitOf(el: HTMLElement): HTMLElement {
  let u = el;
  while (u.parentElement && !u.parentElement.matches("main, body, [data-layout-root]") && u.parentElement.querySelectorAll("[data-chart-id]").length === 1) u = u.parentElement;
  return u;
}

const gapOf = (p: HTMLElement) => parseFloat(getComputedStyle(p).columnGap) || 16;
const basis = (k: number, gap: number) => `calc(${k} / 12 * (100% + ${gap}px) - ${gap}px)`;

/** Turn a section into a wrapping 12-column flex grid, keeping each child's current width. */
function flexify(p: HTMLElement) {
  if (p.dataset.sdpGrid) return;
  const gap = gapOf(p), w = p.clientWidth;
  const kids = Array.from(p.children) as HTMLElement[];
  const spans = kids.map(k => Math.max(1, Math.min(12, Math.round((k.getBoundingClientRect().width + gap) / (w + gap) * 12))));
  p.dataset.sdpGrid = "1";
  Object.assign(p.style, { display: "flex", flexWrap: "wrap", gap: `${gap}px`, alignItems: "stretch" });
  kids.forEach((k, i) => { k.dataset.span = String(spans[i]); k.style.flex = `0 0 ${basis(spans[i], gap)}`; k.style.minWidth = "0"; });
}

export function currentSpan(id: string): number {
  const c = cardEl(id); if (!c) return 12;
  const u = unitOf(c), p = u.parentElement; if (!p) return 12;
  if (u.dataset.span) return Number(u.dataset.span);
  const gap = gapOf(p);
  return Math.max(1, Math.min(12, Math.round((u.getBoundingClientRect().width + gap) / (p.clientWidth + gap) * 12)));
}

function setUnitSpan(u: HTMLElement, k: number) {
  const p = u.parentElement; if (!p) return;
  flexify(p);
  u.dataset.span = String(k); u.style.flex = `0 0 ${basis(k, gapOf(p))}`;
}

/** Live width change while resizing (k in 12ths); `save` persists it. */
export function resizeCard(id: string, k: number, save = false) {
  const c = cardEl(id); if (!c) return;
  setUnitSpan(unitOf(c), Math.max(2, Math.min(12, k)));
  if (save) { const l = read(); l.span[id] = Math.max(2, Math.min(12, k)); write(l); }
}

function swapNodes(a: HTMLElement, b: HTMLElement) {
  const pa = a.parentElement, pb = b.parentElement; if (!pa || !pb) return;
  const mark = document.createComment("swap");
  pa.replaceChild(mark, a); pb.replaceChild(a, b); pa.replaceChild(b, mark);
  const oa = a.style.order; a.style.order = b.style.order; b.style.order = oa;
  for (const [x, p] of [[a, pb], [b, pa]] as const) if (p.dataset.sdpGrid) { if (!x.dataset.span) x.dataset.span = "6"; x.style.flex = `0 0 ${basis(Number(x.dataset.span), gapOf(p))}`; x.style.minWidth = "0"; }
}

const sequence = (p: Element) => Array.from(p.children).map((c, i) => ({ c: c as HTMLElement, o: Number((c as HTMLElement).style.order || i) * 1000 + i })).sort((a, b) => a.o - b.o).map(x => x.c);

/** Move card `srcId` to the place of `dstId`: reorder in a section, swap across sections. */
export function moveCard(srcId: string, dstId: string): boolean {
  const src = cardEl(srcId), dst = cardEl(dstId);
  if (!src || !dst || src === dst) return false;
  const su = unitOf(src), du = unitOf(dst);
  if (su.contains(du) || du.contains(su) || !su.parentElement || !du.parentElement) return false;
  const l = read();
  if (su.parentElement !== du.parentElement) { swapNodes(su, du); l.swaps.push([srcId, dstId]); write(l); return true; }
  const p = su.parentElement, all = sequence(p), seq = all.filter(x => x !== su);
  seq.splice(seq.indexOf(du) + (all.indexOf(su) < all.indexOf(du) ? 1 : 0), 0, su);
  seq.forEach((k, i) => { k.style.order = String(i); const id = idOf(k); if (id) l.order[id] = i; });
  write(l); return true;
}

/** Delete (hide) a card on this page; restoreAll() brings deleted cards back. */
export function hideCard(id: string) { const l = read(); if (!l.hidden.includes(id)) l.hidden.push(id); write(l); const c = cardEl(id); if (c) unitOf(c).style.display = "none"; }
export const hiddenCount = () => read().hidden.length;
export function restoreAll() { const l = read(); l.hidden.forEach(id => { const c = cardEl(id); if (c) unitOf(c).style.display = ""; }); l.hidden = []; write(l); }

const applied = new WeakSet<HTMLElement>();
/** Apply saved hidden/span/order to this card; replays cross-section swaps once both ends exist. */
export function applyOrder(card: HTMLElement) {
  const l = read(), id = card.dataset.chartId; if (!id) return;
  const u = unitOf(card);
  if (l.hidden.includes(id)) u.style.display = "none";
  if (l.swaps.length && document.body.dataset.swapsDone !== location.pathname) {
    if (l.swaps.every(([a, b]) => cardEl(a) && cardEl(b))) {
      document.body.dataset.swapsDone = location.pathname;
      l.swaps.forEach(([a, b]) => { const x = cardEl(a), y = cardEl(b); if (x && y) { const xu = unitOf(x), yu = unitOf(y); if (xu.parentElement !== yu.parentElement) swapNodes(xu, yu); } });
      document.querySelectorAll<HTMLElement>("[data-chart-id]").forEach(c => applied.delete(c));
    }
  }
  if (applied.has(card)) return; applied.add(card);
  if (l.span[id]) setUnitSpan(u, l.span[id]);
  const p = u.parentElement; if (!p) return;
  const kids = Array.from(p.children) as HTMLElement[];
  if (kids.some(k => { const i = idOf(k); return i && l.order[i] !== undefined; }))
    kids.forEach((k, i) => { const i2 = idOf(k); k.style.order = String(i2 && l.order[i2] !== undefined ? l.order[i2] : i); });
}

/** Forget this page's layout (Maintain menu → Reset layout); a reload restores page defaults. */
export function resetOrder() { try { localStorage.removeItem(key()); } catch {} location.reload(); }

export const hasCustomOrder = () => { const l = read(); return Object.keys(l.order).length + l.swaps.length + Object.keys(l.span).length + l.hidden.length > 0; };
