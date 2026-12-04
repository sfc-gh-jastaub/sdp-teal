"use client";

// Revenue Pivot — Excel-style pivot table over the revenue plan.
// Fields (Account, dimensions, Time) can be dragged onto Rows or Columns; nested levels get
// outline expand/collapse (+/− boxes, level buttons 1..n), subtotals and grand totals.
// The cube is built client-side from the same BU × month rows the revenue grid edits, spread
// over Entity / Product / Channel with the config shares, so its totals tie to the grid.

import { useMemo, useState, useCallback, useEffect, Fragment } from "react";
import { CONFIG } from "@/lib/industry-config-data";
import { BU_ENTITY_SHARES, PRODUCT_SHARES, CHANNEL_SPLITS, REVENUE_PXQ_DATA, DIM_1_LABEL, DIM_2_LABEL, DIM_3_LABEL, PXQ_VOLUME_LABEL, PXQ_PRICE_LABEL, REVENUE_LABEL, CURRENCY_CODE } from "@/lib/planning-constants";
import { fiscalYearOf, fiscalQuarterKey } from "@/lib/fiscal";
import { ArrowLeftRight, RotateCcw, Download, Flame, GripVertical, X, Rows3, Columns3, LayoutGrid, Check, ChevronsUpDown } from "lucide-react";

type FieldId = "account" | "entity" | "bu" | "product" | "channel" | "time";
type LevelId = "account" | "entity" | "bu" | "product" | "channel" | "year" | "quarter" | "month";
type AccountId = "gross" | "ra" | "net" | "units" | "price";
type ValueMode = "abs" | "pctGrand" | "pctRow" | "pctCol";
type Axis = "rows" | "cols";

export interface PivotPeriod { key: string; label: string; isActual: boolean }
export interface PivotSourceRow { bu: string; values: Record<string, number> }

interface Props {
  rows: PivotSourceRow[];
  periods: PivotPeriod[];
  entities: string[];          // active entity filter (empty = all)
  businessUnit: string;        // "ALL" or one BU
  products: string[];          // active product filter (empty = all)
  channels: string[];          // active channel filter (empty = all)
  returnsRate?: number;        // Returns & Allowances as share of gross (0.02 = 2%)
  gridTotal?: number;          // sum of the revenue grid's total row, for the tie-out badge
  versionLabel?: string;
  canEdit?: boolean;                                  // role/phase may write revenue
  leafOverrides?: Record<string, number>;             // pinned input-grain values (gross), keyed bu|entity|product|channel|month
  onLeafEdit?: (leafKey: string, gross: number, bu: string, periodKey: string, newBuTotal: number) => void;
}

interface Fact { k: Partial<Record<LevelId, string>>; g: number; u: number }
interface PNode { key: string; dimKey: string; level: LevelId; member: string; label: string; depth: number; acct?: AccountId; lv: LevelId[]; children: PNode[]; actualState?: "act" | "fc" | "mix" }
interface VCol { node: PNode | null; total: boolean; grand: boolean }
interface VRow { node: PNode | null; grand: boolean }

const SEP = "\u0001";
const CHANNEL_LABEL = CONFIG.dimensions.quinary?.label || "Channel";

const FIELD_META: Record<FieldId, { label: string; icon: string }> = {
  account: { label: "Account", icon: "Σ" },
  entity: { label: DIM_1_LABEL, icon: "◧" },
  bu: { label: DIM_2_LABEL, icon: "▤" },
  product: { label: DIM_3_LABEL, icon: "▦" },
  channel: { label: CHANNEL_LABEL, icon: "◈" },
  time: { label: "Time", icon: "◷" },
};
const LEVEL_LABEL: Record<LevelId, string> = {
  account: "Account", entity: DIM_1_LABEL, bu: DIM_2_LABEL, product: DIM_3_LABEL, channel: CHANNEL_LABEL,
  year: "Year", quarter: "Quarter", month: "Month",
};

const ACCOUNTS: { id: AccountId; label: string; kind: "amount" | "units" | "price" }[] = [
  { id: "gross", label: "Gross Sales", kind: "amount" },
  { id: "ra", label: "Returns & Allowances", kind: "amount" },
  { id: "net", label: REVENUE_LABEL === "Gross Sales" ? "Net Sales" : REVENUE_LABEL, kind: "amount" },
  { id: "units", label: PXQ_VOLUME_LABEL, kind: "units" },
  { id: "price", label: `Avg ${PXQ_PRICE_LABEL}`, kind: "price" },
];
const ACCT = Object.fromEntries(ACCOUNTS.map(a => [a.id, a])) as Record<AccountId, typeof ACCOUNTS[number]>;

const PRESETS: { id: string; label: string; rows: FieldId[]; cols: FieldId[] }[] = [
  { id: "acct-time", label: "P&L lines × Time", rows: ["account", "bu", "product"], cols: ["time"] },
  { id: "bu-ent", label: `${DIM_2_LABEL} × ${DIM_1_LABEL}`, rows: ["bu", "product"], cols: ["entity"] },
  { id: "ent-time", label: `${DIM_1_LABEL} × Time`, rows: ["entity", "bu"], cols: ["time"] },
  { id: "chan-bu", label: `${CHANNEL_LABEL} × ${DIM_2_LABEL}`, rows: ["channel"], cols: ["bu", "account"] },
];

const levelsOf = (fields: FieldId[]): LevelId[] => fields.flatMap(f => f === "time" ? (["year", "quarter", "month"] as LevelId[]) : [f as LevelId]);

function normalise(rec: Record<string, number>, keys: string[]): Record<string, number> {
  const tot = keys.reduce((s, k) => s + (rec[k] || 0), 0);
  return Object.fromEntries(keys.map(k => [k, tot > 0 ? (rec[k] || 0) / tot : 1 / Math.max(keys.length, 1)]));
}

function fmtValue(v: number | null, kind: "amount" | "units" | "price" | "pct"): string {
  if (v === null || !isFinite(v)) return "";
  if (kind === "pct") return `${v.toFixed(1)}%`;
  const a = Math.abs(v);
  let s: string;
  if (kind === "amount") { const m = a / 1e6; s = m >= 100 ? m.toFixed(0) : m >= 10 ? m.toFixed(1) : m.toFixed(2); s = Number(s).toLocaleString("en-US", { minimumFractionDigits: s.includes(".") ? s.split(".")[1].length : 0 }); }
  else if (kind === "units") { const k = a / 1e3; s = k >= 100 ? Math.round(k).toLocaleString("en-US") : k.toFixed(1); }
  else s = a.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return v < 0 ? `(${s})` : s;
}

export function RevenuePivot({ rows, periods, entities, businessUnit, products, channels, returnsRate = 0.02, gridTotal, versionLabel, canEdit = true, leafOverrides = {}, onLeafEdit }: Props) {
  const channelKeys = useMemo(() => {
    const k = Object.keys(CHANNEL_SPLITS || {});
    return k.length ? k : (CONFIG.dimensions.quinary?.values || []);
  }, []);
  const availableFields = useMemo<FieldId[]>(() => (["account", "bu", "product", "entity", "channel", "time"] as FieldId[]).filter(f => f !== "channel" || channelKeys.length > 0), [channelKeys]);

  const [rowFields, setRowFields] = useState<FieldId[]>(PRESETS[0].rows);
  const [colFields, setColFields] = useState<FieldId[]>(PRESETS[0].cols);
  const [measure, setMeasure] = useState<AccountId>("gross");
  const [mode, setMode] = useState<ValueMode>("abs");
  const [heat, setHeat] = useState(true);
  const [subtotals, setSubtotals] = useState(true);
  const [grandTotals, setGrandTotals] = useState(true);
  const [sortDir, setSortDir] = useState<"natural" | "desc" | "asc">("natural");
  const [rowExp, setRowExp] = useState<Set<string>>(new Set());
  const [colExp, setColExp] = useState<Set<string>>(new Set());
  const [drag, setDrag] = useState<{ field: FieldId; from: Axis | "pool" } | null>(null);
  const [dropAt, setDropAt] = useState<{ axis: Axis | "pool"; index: number } | null>(null);
  const [hoverCol, setHoverCol] = useState<number | null>(null);
  const [hoverRow, setHoverRow] = useState<number | null>(null);
  const [flash, setFlash] = useState(0);

  const rowLevels = useMemo(() => levelsOf(rowFields), [rowFields]);
  const colLevels = useMemo(() => levelsOf(colFields), [colFields]);
  const usedDims = useMemo(() => new Set<LevelId>([...rowLevels, ...colLevels]), [rowLevels, colLevels]);

  // ── Member universes (respecting the page filters) ──────────────────────
  const allEntities = CONFIG.dimensions.primary.values;
  const allProducts = CONFIG.dimensions.tertiary.values;
  const buProducts: Record<string, string[]> = (CONFIG as any).buProducts || {};
  const order = useMemo(() => {
    const o: Partial<Record<LevelId, Map<string, number>>> = {};
    const idx = (arr: string[]) => new Map(arr.map((v, i) => [v, i]));
    o.entity = idx(allEntities); o.bu = idx(rows.map(r => r.bu)); o.product = idx(allProducts); o.channel = idx(channelKeys);
    o.account = idx(ACCOUNTS.map(a => a.id));
    o.month = idx(periods.map(p => p.key));
    o.quarter = idx([...new Set(periods.map(p => fiscalQuarterKey(p.key)))]);
    o.year = idx([...new Set(periods.map(p => String(fiscalYearOf(p.key))))]);
    return o;
  }, [rows, periods, channelKeys, allEntities, allProducts]);

  // ── Input grain: every BU × entity × product × channel leaf with its base share ──
  const leafGrain = useCallback((bu: string) => {
    const eS = normalise(BU_ENTITY_SHARES[bu] || {}, allEntities);
    const own = buProducts[bu]?.length ? buProducts[bu] : allProducts;
    const pS = normalise(PRODUCT_SHARES || {}, own);
    const chs = channelKeys.length ? channelKeys : [""];
    const cS = channelKeys.length ? normalise(CHANNEL_SPLITS || {}, channelKeys) : { "": 1 } as Record<string, number>;
    const out: { e: string; p: string; c: string; s: number }[] = [];
    for (const e of allEntities) for (const p of own) for (const c of chs) out.push({ e, p, c, s: eS[e] * pS[p] * cS[c] });
    return out;
  }, [allEntities, allProducts, buProducts, channelKeys]);
  // Pinned leaves keep their value; the rest of the BU-month is spread over the other leaves by share
  const leafValue = useCallback((bu: string, month: string, buTotal: number, e: string, p: string, c: string) => {
    const pinned = leafOverrides[`${bu}|${e}|${p}|${c}|${month}`];
    if (pinned !== undefined) return pinned;
    const grain = leafGrain(bu);
    let pinnedSum = 0, freeShare = 0, mine = 0;
    for (const lf of grain) {
      const o = leafOverrides[`${bu}|${lf.e}|${lf.p}|${lf.c}|${month}`];
      if (o !== undefined) pinnedSum += o; else freeShare += lf.s;
      if (lf.e === e && lf.p === p && lf.c === c) mine = lf.s;
    }
    return freeShare > 0 ? Math.max(0, buTotal - pinnedSum) * mine / freeShare : 0;
  }, [leafOverrides, leafGrain]);

  // ── Facts: enumerate only the dimensions placed on an axis; others collapse into share sums ──
  const facts = useMemo<Fact[]>(() => {
    const out: Fact[] = [];
    const entSel = entities.length ? allEntities.filter(e => entities.includes(e)) : allEntities;
    const chShares = normalise(CHANNEL_SPLITS || {}, channelKeys);
    const chSel = channels.length ? channelKeys.filter(c => channels.includes(c)) : channelKeys;
    const chList = usedDims.has("channel") ? chSel.map(c => [c, chShares[c]] as const) : [["", chSel.reduce((s, c) => s + chShares[c], 0)] as const];
    const pIdx = new Map(periods.map((p, i) => [p.key, i]));
    const ovBm = new Set(Object.keys(leafOverrides).map(k => { const a = k.split("|"); return a[0] + "|" + a[4]; }));
    for (const r of rows) {
      if (businessUnit !== "ALL" && r.bu !== businessUnit) continue;
      const eShares = normalise(BU_ENTITY_SHARES[r.bu] || {}, allEntities);
      const own = buProducts[r.bu]?.length ? buProducts[r.bu] : allProducts;
      const pShares = normalise(PRODUCT_SHARES || {}, own);
      const prodSel = products.length ? own.filter(p => products.includes(p)) : own;
      if (prodSel.length === 0) continue;
      const eList = usedDims.has("entity") ? entSel.map(e => [e, eShares[e]] as const) : [["", entSel.reduce((s, e) => s + eShares[e], 0)] as const];
      const pList = usedDims.has("product") ? prodSel.map(p => [p, pShares[p]] as const) : [["", prodSel.reduce((s, p) => s + pShares[p], 0)] as const];
      const px = REVENUE_PXQ_DATA[r.bu];
      for (const p of periods) {
        const v = r.values[p.key] || 0;
        if (!v) continue;
        const price = px ? px.unitPrice * (1 + (pIdx.get(p.key) || 0) * 0.001) : 0;
        const tk = { year: String(fiscalYearOf(p.key)), quarter: fiscalQuarterKey(p.key), month: p.key };
        if (ovBm.has(r.bu + "|" + p.key)) {
          for (const lf of leafGrain(r.bu)) {
            if (!entSel.includes(lf.e) || !prodSel.includes(lf.p) || (chSel.length && !chSel.includes(lf.c))) continue;
            const g = leafValue(r.bu, p.key, v, lf.e, lf.p, lf.c);
            if (!g) continue;
            out.push({ k: { bu: r.bu, entity: usedDims.has("entity") ? lf.e : "", product: usedDims.has("product") ? lf.p : "", channel: usedDims.has("channel") ? lf.c : "", ...tk }, g, u: price > 0 ? g / price : 0 });
          }
          continue;
        }
        for (const [e, se] of eList) for (const [pr, sp] of pList) for (const [c, sc] of chList) {
          const g = v * se * sp * sc;
          if (!g) continue;
          out.push({ k: { bu: r.bu, entity: e, product: pr, channel: c, ...tk }, g, u: price > 0 ? g / price : 0 });
        }
      }
    }
    return out;
  }, [rows, periods, entities, businessUnit, products, channels, usedDims, channelKeys, allEntities, allProducts, buProducts, leafOverrides, leafGrain, leafValue]);

  // ── Aggregation: every (row-prefix × col-prefix) of the non-account levels ──
  const dimRowLevels = useMemo(() => rowLevels.filter(l => l !== "account"), [rowLevels]);
  const dimColLevels = useMemo(() => colLevels.filter(l => l !== "account"), [colLevels]);
  const agg = useMemo(() => {
    const m = new Map<string, [number, number]>();
    for (const f of facts) {
      const rk: string[] = [""]; let acc = "";
      for (const l of dimRowLevels) { acc += SEP + (f.k[l] || ""); rk.push(acc); }
      const ck: string[] = [""]; acc = "";
      for (const l of dimColLevels) { acc += SEP + (f.k[l] || ""); ck.push(acc); }
      for (const r of rk) for (const c of ck) {
        const key = r + "|" + c;
        const cur = m.get(key);
        if (cur) { cur[0] += f.g; cur[1] += f.u; } else m.set(key, [f.g, f.u]);
      }
    }
    return m;
  }, [facts, dimRowLevels, dimColLevels]);

  // ── Axis trees (data-driven, so products nest only under their own BU) ──
  const periodActual = useMemo(() => new Map(periods.map(p => [p.key, p.isActual])), [periods]);
  const periodLabel = useMemo(() => new Map(periods.map(p => [p.key, p.label])), [periods]);
  const labelOf = useCallback((level: LevelId, member: string) => {
    if (level === "account") return ACCT[member as AccountId]?.label || member;
    if (level === "year") return `FY${member.slice(2)}`;
    if (level === "quarter") return `Q${member.split("Q")[1]} FY${member.slice(2, 4)}`;
    if (level === "month") return periodLabel.get(member) || member;
    return member;
  }, [periodLabel]);

  const buildTree = useCallback((levels: LevelId[]): PNode[] => {
    const build = (subset: Fact[], depth: number, parentKey: string, parentDim: string, acct: AccountId | undefined, plv: LevelId[]): PNode[] => {
      if (depth >= levels.length) return [];
      const level = levels[depth];
      const groups = new Map<string, Fact[]>();
      if (level === "account") ACCOUNTS.forEach(a => groups.set(a.id, subset));
      else for (const f of subset) { const k = f.k[level] || ""; const g = groups.get(k); if (g) g.push(f); else groups.set(k, [f]); }
      const ord = order[level];
      const members = [...groups.keys()].sort((a, b) => (ord?.get(a) ?? 1e9) - (ord?.get(b) ?? 1e9));
      return members.map(mbr => {
        const sub = groups.get(mbr)!;
        const key = parentKey + SEP + level + "=" + mbr;
        const dimKey = level === "account" ? parentDim : parentDim + SEP + mbr;
        const a = level === "account" ? (mbr as AccountId) : acct;
        let actualState: PNode["actualState"];
        if (level === "year" || level === "quarter" || level === "month") {
          const ms = [...new Set(sub.map(f => f.k.month!))];
          const act = ms.filter(x => periodActual.get(x)).length;
          actualState = act === ms.length ? "act" : act === 0 ? "fc" : "mix";
        }
        const lv = [...plv, level];
        return { key, dimKey, level, member: mbr, label: labelOf(level, mbr), depth, acct: a, lv, actualState, children: build(sub, depth + 1, key, dimKey, a, lv) };
      });
    };
    return build(facts, 0, "", "", undefined, []);
  }, [facts, order, labelOf, periodActual]);

  const rowTree = useMemo(() => buildTree(rowLevels), [buildTree, rowLevels]);
  const colTree = useMemo(() => buildTree(colLevels), [buildTree, colLevels]);

  const keysToDepth = (tree: PNode[], maxDepth: number) => {
    const s = new Set<string>();
    const walk = (n: PNode) => { if (n.depth < maxDepth && n.children.length) { s.add(n.key); n.children.forEach(walk); } };
    tree.forEach(walk);
    return s;
  };
  const treeDepth = (tree: PNode[]): number => { let d = 0; const w = (n: PNode) => { d = Math.max(d, n.depth + 1); n.children.forEach(w); }; tree.forEach(w); return d; };
  const rowDepth = useMemo(() => treeDepth(rowTree), [rowTree]);
  const colDepth = useMemo(() => treeDepth(colTree), [colTree]);

  // Reset outline when the layout changes: rows open one level, columns open one level
  const layoutKey = rowFields.join(",") + "/" + colFields.join(",");
  useEffect(() => { setRowExp(keysToDepth(rowTree, 1)); setColExp(keysToDepth(colTree, 1)); setFlash(f => f + 1); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [layoutKey]);

  // ── Cell evaluation ──
  const raw = useCallback((rDim: string, cDim: string) => agg.get(rDim + "|" + cDim), [agg]);
  const evalAcct = (a: AccountId, v?: [number, number]): number | null => {
    if (!v) return null;
    const [g, u] = v;
    switch (a) {
      case "gross": return g;
      case "ra": return -g * returnsRate;
      case "net": return g * (1 - returnsRate);
      case "units": return u;
      case "price": return u > 0 ? g / u : null;
    }
  };
  const cellValue = useCallback((r: VRow, c: VCol): { v: number | null; kind: "amount" | "units" | "price" | "pct"; acct: AccountId } => {
    const acct = r.node?.acct ?? c.node?.acct ?? measure;
    const rDim = r.node?.dimKey ?? "";
    const cDim = c.node?.dimKey ?? "";
    const base = evalAcct(acct, raw(rDim, cDim));
    const kind = ACCT[acct].kind;
    if (mode === "abs" || kind === "price" || base === null) return { v: base, kind, acct };
    const denom = mode === "pctGrand" ? evalAcct(acct, raw("", "")) : mode === "pctRow" ? evalAcct(acct, raw(rDim, "")) : evalAcct(acct, raw("", cDim));
    return { v: denom ? (base / denom) * 100 : null, kind: "pct", acct };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw, measure, mode, returnsRate]);

  // Input (base-grain) cells: month + entity + product (+ channel) resolved on an axis or by a
  // single-member page filter, on an input account (Gross Sales, Volume) — the planner's entry grain.
  const resolveMembers = useCallback((r: VRow, c: VCol) => {
    const m: Partial<Record<LevelId, string>> = {};
    for (const n of [r.node, c.node]) if (n) n.key.split(SEP).filter(Boolean).forEach(sg => { const i = sg.indexOf("="); m[sg.slice(0, i) as LevelId] = sg.slice(i + 1); });
    if (!m.entity && (entities.length === 1 || allEntities.length === 1)) m.entity = entities[0] || allEntities[0];
    if (!m.product && products.length === 1) m.product = products[0];
    if (!m.channel && (channels.length === 1 || channelKeys.length <= 1)) m.channel = channels[0] || channelKeys[0] || "";
    if (!m.bu && businessUnit !== "ALL") m.bu = businessUnit;
    if (!m.bu && m.product) { const owners = rows.filter(x => buProducts[x.bu]?.includes(m.product!)); if (owners.length === 1) m.bu = owners[0].bu; }
    return m;
  }, [entities, products, channels, channelKeys, allEntities, businessUnit, rows, buProducts]);
  const isInputCell = useCallback((r: VRow, c: VCol, acct: AccountId) => {
    if (acct !== "gross" && acct !== "units") return false;
    const m = resolveMembers(r, c);
    return !!m.month && !periodActual.get(m.month) && m.entity !== undefined && m.product !== undefined && m.channel !== undefined && m.bu !== undefined;
  }, [resolveMembers, periodActual]);

  // ── Editing input cells ──
  const [editing, setEditing] = useState<{ ri: number; ci: number; text: string } | null>(null);
  const priceOf = (bu: string, month: string) => { const px = REVENUE_PXQ_DATA[bu]; const i = periods.findIndex(p => p.key === month); return px ? px.unitPrice * (1 + Math.max(0, i) * 0.001) : 0; };
  const leafKeyOf = (m: Partial<Record<LevelId, string>>) => `${m.bu}|${m.entity}|${m.product}|${m.channel}|${m.month}`;
  const commitEdit = (r: VRow, c: VCol, acct: AccountId, text: string) => {
    setEditing(null);
    const num = parseFloat(text.replace(/[,\s]/g, "").replace(/^\((.*)\)$/, "-$1"));
    if (!isFinite(num) || !onLeafEdit) return;
    const m = resolveMembers(r, c);
    const src = rows.find(x => x.bu === m.bu);
    if (!src || !m.month) return;
    const price = priceOf(m.bu!, m.month);
    const gross = Math.max(0, acct === "units" ? num * 1e3 * price : num * 1e6);
    const buTotal = src.values[m.month] || 0;
    const cur = leafValue(m.bu!, m.month, buTotal, m.entity!, m.product!, m.channel!);
    if (Math.abs(gross - cur) < 0.5) return;
    onLeafEdit(leafKeyOf(m), gross, m.bu!, m.month, Math.max(0, Math.round(buTotal + gross - cur)));
  };
  const editText = (v: number | null, kind: string) => v === null ? "" : kind === "units" ? (v / 1e3).toFixed(1) : (v / 1e6).toFixed(3);

  // ── Visible rows / columns ──
  const sortKids = useCallback((kids: PNode[]): PNode[] => {
    if (sortDir === "natural" || kids.length < 2 || kids[0].level === "account" || ["year", "quarter", "month"].includes(kids[0].level)) return kids;
    const val = (n: PNode) => evalAcct(n.acct ?? measure, raw(n.dimKey, "")) ?? 0;
    return [...kids].sort((a, b) => sortDir === "desc" ? val(b) - val(a) : val(a) - val(b));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortDir, raw, measure]);

  const visRows = useMemo<VRow[]>(() => {
    const out: VRow[] = [];
    const walk = (n: PNode) => { out.push({ node: n, grand: false }); if (rowExp.has(n.key)) sortKids(n.children).forEach(walk); };
    sortKids(rowTree).forEach(walk);
    if (rowLevels.length === 0) return [{ node: null, grand: true }];
    if (grandTotals && rowLevels[0] !== "account") out.push({ node: null, grand: true });
    return out;
  }, [rowTree, rowExp, sortKids, grandTotals, rowLevels]);

  const visCols = useMemo<VCol[]>(() => {
    const out: VCol[] = [];
    const walk = (n: PNode) => {
      if (colExp.has(n.key) && n.children.length) { n.children.forEach(walk); if (subtotals) out.push({ node: n, total: true, grand: false }); }
      else out.push({ node: n, total: false, grand: false });
    };
    colTree.forEach(walk);
    if (colLevels.length === 0) return [{ node: null, total: false, grand: true }];
    if (grandTotals && colLevels[0] !== "account") out.push({ node: null, total: false, grand: true });
    return out;
  }, [colTree, colExp, subtotals, grandTotals, colLevels]);

  // Header rows (Excel tabular): expanded parents span their children + total column
  const headerRows = useMemo(() => {
    const H = Math.max(1, (() => { let d = 1; const w = (n: PNode) => { d = Math.max(d, n.depth + 1); if (colExp.has(n.key)) n.children.forEach(w); }; colTree.forEach(w); return d; })());
    const hr: { col0: number; colSpan: number; rowSpan: number; node: PNode | null; kind: "node" | "total" | "grand" }[][] = Array.from({ length: H }, () => []);
    let ci = 0;
    const count = (n: PNode): number => colExp.has(n.key) && n.children.length ? n.children.reduce((s, c) => s + count(c), 0) + (subtotals ? 1 : 0) : 1;
    const walk = (n: PNode) => {
      if (colExp.has(n.key) && n.children.length) {
        hr[n.depth].push({ col0: ci, colSpan: count(n), rowSpan: 1, node: n, kind: "node" });
        n.children.forEach(walk);
        if (subtotals) { hr[n.depth + 1].push({ col0: ci, colSpan: 1, rowSpan: H - n.depth - 1, node: n, kind: "total" }); ci++; }
      } else { hr[n.depth].push({ col0: ci, colSpan: 1, rowSpan: H - n.depth, node: n, kind: "node" }); ci++; }
    };
    colTree.forEach(walk);
    if (colLevels.length === 0 || (grandTotals && colLevels[0] !== "account")) hr[0].push({ col0: ci, colSpan: 1, rowSpan: H, node: null, kind: "grand" });
    return hr;
  }, [colTree, colExp, subtotals, grandTotals, colLevels]);

  // Matrix + heat scale (leaf × leaf cells only, per account)
  const matrix = useMemo(() => visRows.map(r => visCols.map(c => cellValue(r, c))), [visRows, visCols, cellValue]);
  const heatMax = useMemo(() => {
    const mx: Partial<Record<AccountId, number>> = {};
    visRows.forEach((r, ri) => {
      if (r.grand || (r.node && rowExp.has(r.node.key) && r.node.children.length)) return;
      visCols.forEach((c, ci) => {
        if (c.grand || c.total) return;
        const cell = matrix[ri][ci];
        if (cell.v === null || cell.kind === "price") return;
        mx[cell.acct] = Math.max(mx[cell.acct] || 0, Math.abs(cell.v));
      });
    });
    return mx;
  }, [matrix, visRows, visCols, rowExp]);

  // ── Expand / collapse ──
  const toggle = (axis: Axis, key: string) => (axis === "rows" ? setRowExp : setColExp)(prev => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });
  const setLevel = (axis: Axis, lvl: number) => axis === "rows" ? setRowExp(keysToDepth(rowTree, lvl)) : setColExp(keysToDepth(colTree, lvl));
  const currentLevel = (axis: Axis) => {
    const tree = axis === "rows" ? rowTree : colTree; const exp = axis === "rows" ? rowExp : colExp;
    for (let l = 0; l <= (axis === "rows" ? rowDepth : colDepth); l++) { const s = keysToDepth(tree, l); if (s.size === exp.size && [...s].every(k => exp.has(k))) return l; }
    return -1;
  };

  // ── Field moves (drag & drop + click) ──
  const moveField = (field: FieldId, to: Axis | "pool", index?: number) => {
    let r = rowFields.filter(f => f !== field), c = colFields.filter(f => f !== field);
    if (to === "rows") { const i = index ?? r.length; r = [...r.slice(0, i), field, ...r.slice(i)]; }
    if (to === "cols") { const i = index ?? c.length; c = [...c.slice(0, i), field, ...c.slice(i)]; }
    setRowFields(r); setColFields(c);
  };
  const adjustedIndex = (axis: Axis | "pool", index: number) => {
    if (!drag || drag.from !== axis || axis === "pool") return index;
    const list = axis === "rows" ? rowFields : colFields;
    const cur = list.indexOf(drag.field);
    return cur >= 0 && cur < index ? index - 1 : index;
  };
  const onDrop = (axis: Axis | "pool") => {
    if (!drag) return;
    const idx = dropAt && dropAt.axis === axis ? adjustedIndex(axis, dropAt.index) : undefined;
    moveField(drag.field, axis, idx);
    setDrag(null); setDropAt(null);
  };
  const swap = () => { setRowFields(colFields); setColFields(rowFields); };
  const applyPreset = (p: typeof PRESETS[number]) => { setRowFields(p.rows.filter(f => availableFields.includes(f))); setColFields(p.cols.filter(f => availableFields.includes(f))); };
  const pool = availableFields.filter(f => !rowFields.includes(f) && !colFields.includes(f));

  // ── Export ──
  const exportCsv = () => {
    const esc = (s: string) => /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    const colName = (c: VCol) => c.grand ? "Grand Total" : (() => { const parts: string[] = []; let k = c.node!.key; const segs = k.split(SEP).filter(Boolean); segs.forEach(sg => { const [lv, m] = sg.split("="); parts.push(labelOf(lv as LevelId, m)); }); return parts.join(" / ") + (c.total ? " Total" : ""); })();
    const lines = [["", ...visCols.map(colName)].map(esc).join(",")];
    visRows.forEach((r, ri) => {
      const label = r.grand ? "Grand Total" : "  ".repeat(r.node!.depth) + r.node!.label;
      lines.push([esc(label), ...matrix[ri].map(c => c.v === null ? "" : c.kind === "amount" ? (c.v / 1e6).toFixed(3) : c.v.toFixed(2))].join(","));
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "revenue-pivot.csv"; a.click(); URL.revokeObjectURL(a.href);
  };

  // ── Tie-out ──
  const pivotGross = useMemo(() => facts.reduce((s, f) => s + f.g, 0), [facts]);
  const ties = gridTotal !== undefined && gridTotal > 0 ? Math.abs(pivotGross / gridTotal - 1) < 0.005 : null;
  const unitNote = mode !== "abs" ? "% share" : `${CURRENCY_CODE} M · ${PXQ_VOLUME_LABEL} k · ${PXQ_PRICE_LABEL} ${CURRENCY_CODE}`;
  const measureResolved = rowLevels.includes("account") || colLevels.includes("account");

  // ── Render helpers ──
  const OutlineBox = ({ open, onClick, label }: { open: boolean; onClick: () => void; label: string }) => (
    <button className="pv-ob" aria-expanded={open} aria-label={`${open ? "Collapse" : "Expand"} ${label}`} onClick={e => { e.stopPropagation(); onClick(); }}>
      <svg width="9" height="9" viewBox="0 0 9 9"><path d="M1.5 4.5h6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />{!open && <path d="M4.5 1.5v6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />}</svg>
    </button>
  );
  const LevelButtons = ({ axis, depth }: { axis: Axis; depth: number }) => depth < 2 ? null : (
    <div className="pv-levels" title={`Outline level (${axis === "rows" ? "rows" : "columns"})`}>
      {Array.from({ length: depth }, (_, i) => (
        <button key={i} className={currentLevel(axis) === i ? "on" : ""} onClick={() => setLevel(axis, i)}>{i + 1}</button>
      ))}
    </div>
  );

  const zone = (axis: Axis | "pool", title: string, fields: FieldId[], icon: React.ReactNode) => (
    <div
      className={`pv-zone${drag ? " armed" : ""}${dropAt?.axis === axis ? " over" : ""}`}
      onDragOver={e => { e.preventDefault(); if (!dropAt || dropAt.axis !== axis) setDropAt({ axis, index: fields.length }); }}
      onDragLeave={e => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setDropAt(null); }}
      onDrop={e => { e.preventDefault(); onDrop(axis); }}
    >
      <div className="pv-zone-title">{icon}<span>{title}</span>{axis !== "pool" && <span className="pv-zone-count">{fields.length}</span>}</div>
      <div className="pv-chips">
        {fields.length === 0 && <span className="pv-empty">{axis === "pool" ? "All fields in use" : "Drop fields here"}</span>}
        {fields.map((f, i) => (
          <Fragment key={f}>
            {dropAt?.axis === axis && dropAt.index === i && drag?.field !== f && <span className="pv-caret" />}
            <span
              className={`pv-chip${drag?.field === f ? " dragging" : ""}${f === "account" ? " acct" : ""}`}
              draggable
              onDragStart={e => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", f); setDrag({ field: f, from: axis }); }}
              onDragEnd={() => { setDrag(null); setDropAt(null); }}
              onDragOver={e => { e.preventDefault(); e.stopPropagation(); const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); const idx = e.clientX < r.left + r.width / 2 ? i : i + 1; if (dropAt?.axis !== axis || dropAt.index !== idx) setDropAt({ axis, index: idx }); }}
              onDoubleClick={() => moveField(f, axis === "rows" ? "cols" : "rows")}
              title={axis === "pool" ? "Drag to Rows or Columns (double-click adds to Rows)" : "Drag to reorder or move · double-click to switch axis"}
            >
              <GripVertical size={11} className="pv-grip" />
              <span className="pv-chip-ic">{FIELD_META[f].icon}</span>
              {FIELD_META[f].label}
              {f === "time" && <span className="pv-chip-sub">Y › Q › M</span>}
              {axis !== "pool" && <button className="pv-chip-x" aria-label={`Remove ${FIELD_META[f].label}`} onClick={e => { e.stopPropagation(); moveField(f, "pool"); }}><X size={10} /></button>}
            </span>
          </Fragment>
        ))}
        {dropAt?.axis === axis && dropAt.index === fields.length && <span className="pv-caret" />}
      </div>
    </div>
  );

  const rowHeaderLabel = rowLevels.length ? rowFields.map(f => FIELD_META[f].label).join(" › ") : "Total";

  return (
    <div className="pv-root">
      <style>{PV_CSS}</style>

      {/* Field list */}
      <div className="pv-fields card">
        <div className="pv-fields-grid">
          {zone("pool", "Fields", pool, <LayoutGrid size={12} />)}
          {zone("rows", "Rows", rowFields, <Rows3 size={12} />)}
          {zone("cols", "Columns", colFields, <Columns3 size={12} />)}
        </div>
        <div className="pv-toolbar">
          <button className="pv-btn" onClick={swap} title="Swap rows and columns"><ArrowLeftRight size={12} /> Swap axes</button>
          <div className="pv-presets">
            {PRESETS.map(p => <button key={p.id} className={`pv-pill${p.rows.join() === rowFields.join() && p.cols.join() === colFields.join() ? " on" : ""}`} onClick={() => applyPreset(p)}>{p.label}</button>)}
          </div>
          <span className="pv-sep" />
          <label className="pv-sel" title={measureResolved ? "Used where no Account is on an axis (subtotals above Account level)" : "Value shown in every cell"}>
            <span>Value</span>
            <select value={measure} onChange={e => setMeasure(e.target.value as AccountId)}>
              {ACCOUNTS.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
            </select>
          </label>
          <div className="pv-seg" role="radiogroup" aria-label="Show values as">
            {([["abs", "Value"], ["pctGrand", "% Grand"], ["pctRow", "% Row"], ["pctCol", "% Col"]] as [ValueMode, string][]).map(([m, l]) => (
              <button key={m} role="radio" aria-checked={mode === m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>{l}</button>
            ))}
          </div>
          <button className={`pv-btn${sortDir !== "natural" ? " on" : ""}`} onClick={() => setSortDir(s => s === "natural" ? "desc" : s === "desc" ? "asc" : "natural")} title="Sort row members by their total">
            <ChevronsUpDown size={12} /> {sortDir === "natural" ? "Natural order" : sortDir === "desc" ? "Largest first" : "Smallest first"}
          </button>
          <button className={`pv-btn${heat ? " on" : ""}`} onClick={() => setHeat(h => !h)} title="Heat map"><Flame size={12} /> Heat</button>
          <button className={`pv-btn${subtotals ? " on" : ""}`} onClick={() => setSubtotals(s => !s)}>Subtotals</button>
          <button className={`pv-btn${grandTotals ? " on" : ""}`} onClick={() => setGrandTotals(s => !s)}>Grand totals</button>
          <span style={{ flex: 1 }} />
          <button className="pv-btn" onClick={() => applyPreset(PRESETS[0])} title="Reset layout"><RotateCcw size={12} /></button>
          <button className="pv-btn" onClick={exportCsv} title="Export visible pivot to CSV"><Download size={12} /> CSV</button>
        </div>
      </div>

      {/* Pivot grid */}
      <div className="pv-card card">
        <div className="pv-head">
          <span className="pv-title">{measureResolved ? "Account Pivot" : `${ACCT[measure].label} Pivot`}</span>
          <span className="pv-muted">{unitNote}{versionLabel ? ` · ${versionLabel}` : ""}</span>
          <span style={{ flex: 1 }} />
          {ties !== null && (
            <span className={`pv-tie${ties ? " ok" : " warn"}`} title={`Pivot gross ${fmtValue(pivotGross, "amount")}M vs revenue grid ${fmtValue(gridTotal!, "amount")}M`}>
              {ties ? <Check size={11} /> : "!"} {ties ? "Ties to revenue grid" : "Differs from grid"}
            </span>
          )}
          <span className="pv-legend"><i className="inp" />INPUT<i className="act" />ACT<i className="fc" />FC</span>
        </div>
        <div className="pv-scroll" key={flash} onMouseLeave={() => { setHoverCol(null); setHoverRow(null); }}>
          <table className="pv-table">
            <thead>
              {headerRows.map((hr, d) => (
                <tr key={d}>
                  {d === 0 && (
                    <th className="pv-corner" rowSpan={headerRows.length}>
                      <div className="pv-corner-in">
                        <span className="pv-corner-label">{rowHeaderLabel}</span>
                        <div className="pv-corner-tools">
                          <LevelButtons axis="rows" depth={rowDepth} />
                          {colDepth >= 2 && <span className="pv-axis-tag">Cols</span>}
                          <LevelButtons axis="cols" depth={colDepth} />
                        </div>
                      </div>
                    </th>
                  )}
                  {hr.map(h => {
                    const n = h.node;
                    const isHover = hoverCol !== null && hoverCol >= h.col0 && hoverCol < h.col0 + h.colSpan;
                    const st = n?.actualState;
                    const expandable = !!n && h.kind === "node" && n.children.length > 0;
                    return (
                      <th key={(n?.key || "grand") + h.kind} colSpan={h.colSpan} rowSpan={h.rowSpan}
                        className={`pv-ch ${h.kind}${isHover ? " hov" : ""}${st ? " " + st : ""}${h.colSpan > 1 ? " span" : ""}`}>
                        <div className="pv-ch-in">
                          {expandable && <OutlineBox open={colExp.has(n!.key)} onClick={() => toggle("cols", n!.key)} label={n!.label} />}
                          <span className="pv-ch-label">{h.kind === "grand" ? "Grand Total" : h.kind === "total" ? `${n!.label} Total` : n!.label}</span>
                          {st && h.kind !== "grand" && <i className={`pv-dot ${st}`} title={st === "act" ? "Actuals" : st === "fc" ? "Forecast" : "Actuals + Forecast"} />}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {visRows.map((r, ri) => {
                const n = r.node;
                const open = !!n && rowExp.has(n.key) && n.children.length > 0;
                const blankParent = open && !subtotals;
                const depthCls = r.grand ? "grand" : open ? `parent d${Math.min(n!.depth, 4)}` : `leaf d${Math.min(n!.depth, 4)}`;
                return (
                  <tr key={n?.key || "grand"} className={`pv-r ${depthCls}${hoverRow === ri ? " hov" : ""}`} onMouseEnter={() => setHoverRow(ri)}>
                    <th className="pv-rh" scope="row">
                      <div className="pv-rh-in" style={{ paddingLeft: 8 + (n?.depth || 0) * 16 }}>
                        {n && n.children.length > 0 ? <OutlineBox open={open} onClick={() => toggle("rows", n.key)} label={n.label} /> : <span className="pv-ob-sp" />}
                        <span className="pv-rh-label" title={n ? `${LEVEL_LABEL[n.level]}: ${n.label}` : "Grand Total"}>{r.grand ? "Grand Total" : n!.label}</span>
                        {n && n.level === "account" && <span className={`pv-kind ${ACCT[n.member as AccountId].kind}`}>{ACCT[n.member as AccountId].kind === "amount" ? CURRENCY_CODE : ACCT[n.member as AccountId].kind === "units" ? "k" : "avg"}</span>}
                        {n && open && !n.acct && !colLevels.includes("account") && <span className="pv-measure-tag">{ACCT[measure].label}</span>}
                      </div>
                    </th>
                    {visCols.map((c, ci) => {
                      const cell = matrix[ri][ci];
                      const showVal = !blankParent;
                      const mx = heatMax[cell.acct] || 0;
                      const leafCell = !r.grand && !open && !c.grand && !c.total;
                      const input = showVal && cell.v !== null && mode === "abs" && isInputCell(r, c, cell.acct);
                      const editable = input && canEdit && !!onLeafEdit;
                      const pinned = input && leafOverrides[leafKeyOf(resolveMembers(r, c))] !== undefined;
                      const isEd = editing?.ri === ri && editing?.ci === ci;
                      const t = !input && heat && leafCell && cell.v !== null && mx > 0 && cell.kind !== "price" ? Math.min(1, Math.abs(cell.v) / mx) : 0;
                      const fc = c.node?.actualState === "fc";
                      return (
                        <td key={ci}
                          className={`pv-c${c.total ? " sub" : ""}${c.grand ? " gt" : ""}${fc ? " fc" : ""}${hoverCol === ci ? " hov" : ""}${cell.v !== null && cell.v < 0 ? " neg" : ""}${input ? " inp" : ""}${pinned ? " pin" : ""}${isEd ? " ed" : ""}`}
                          title={input ? (editable ? `Input cell — type to enter ${cell.acct === "units" ? `${PXQ_VOLUME_LABEL} (k)` : `${CURRENCY_CODE} M`}${pinned ? " · pinned value" : ""}` : "Input cell — read-only for your role") : undefined}
                          tabIndex={editable ? 0 : undefined}
                          onDoubleClick={editable ? () => setEditing({ ri, ci, text: editText(cell.v, cell.kind) }) : undefined}
                          onKeyDown={editable && !isEd ? (e => {
                            if (e.key === "Enter" || e.key === "F2") { e.preventDefault(); setEditing({ ri, ci, text: editText(cell.v, cell.kind) }); }
                            else if (/^[0-9.\-]$/.test(e.key)) { e.preventDefault(); setEditing({ ri, ci, text: e.key }); }
                          }) : undefined}
                          style={t > 0 ? { ["--heat" as any]: (0.06 + t * 0.34).toFixed(3) } : undefined}
                          onMouseEnter={() => setHoverCol(ci)}>
                          {isEd ? (
                            <input className="pv-edit" autoFocus value={editing!.text}
                              onFocus={e => { if (e.currentTarget.value.length > 1) e.currentTarget.select(); }}
                              onChange={e => setEditing({ ri, ci, text: e.target.value })}
                              onBlur={() => commitEdit(r, c, cell.acct, editing!.text)}
                              onKeyDown={e => { if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); (e.currentTarget as HTMLInputElement).blur(); } else if (e.key === "Escape") { e.preventDefault(); setEditing(null); } }} />
                          ) : showVal ? fmtValue(cell.v, cell.kind) : ""}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="pv-foot">
          <span>{visRows.length} rows × {visCols.length} columns</span>
          <span className="pv-muted">Drag fields between Fields, Rows and Columns · ⊞/⊟ expand or collapse · 1 2 3 jump to an outline level · yellow = input grain (forecast months) — type to enter · R&amp;A at {(returnsRate * 100).toFixed(1)}% of gross</span>
        </div>
      </div>
    </div>
  );
}

const PV_CSS = `
.pv-root{display:flex;flex-direction:column;gap:12px;font-variant-numeric:tabular-nums}
.pv-root button{font-family:inherit}
.pv-fields{padding:12px 14px 10px}
.pv-fields-grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px}
.pv-zone{border:1px dashed var(--bg-card-border);border-radius:10px;padding:8px 10px 10px;min-height:66px;background:var(--bg-secondary);transition:border-color .15s,background .15s,box-shadow .15s}
.pv-zone.armed{border-color:color-mix(in srgb,var(--accent) 45%,transparent)}
.pv-zone.over{border-style:solid;border-color:var(--accent);background:color-mix(in srgb,var(--accent) 7%,var(--bg-secondary));box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 14%,transparent)}
.pv-zone-title{display:flex;align-items:center;gap:6px;font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--text-muted);margin-bottom:7px}
.pv-zone-count{margin-left:auto;font-size:10px;min-width:16px;height:16px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;background:var(--bg-card);border:1px solid var(--bg-card-border);color:var(--text-secondary)}
.pv-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;min-height:28px}
.pv-empty{font-size:11px;color:var(--text-muted);font-style:italic}
.pv-chip{display:inline-flex;align-items:center;gap:5px;height:27px;padding:0 6px 0 4px;border-radius:7px;background:var(--bg-card);border:1px solid var(--bg-card-border);box-shadow:var(--shadow-xs);font-size:11.5px;font-weight:600;color:var(--text-primary);cursor:grab;user-select:none;transition:transform .12s,box-shadow .12s,opacity .12s,border-color .12s}
.pv-chip:hover{border-color:color-mix(in srgb,var(--accent) 50%,var(--bg-card-border));box-shadow:var(--shadow-sm);transform:translateY(-1px)}
.pv-chip:active{cursor:grabbing}
.pv-chip.dragging{opacity:.35}
.pv-chip.acct{background:color-mix(in srgb,var(--accent) 8%,var(--bg-card))}
.pv-grip{color:var(--text-muted);opacity:.7}
.pv-chip-ic{width:16px;height:16px;border-radius:4px;display:inline-flex;align-items:center;justify-content:center;font-size:10px;background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent)}
.pv-chip-sub{font-size:9.5px;font-weight:500;color:var(--text-muted)}
.pv-chip-x{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:4px;border:none;background:transparent;color:var(--text-muted);cursor:pointer}
.pv-chip-x:hover{background:var(--bg-hover);color:var(--text-primary)}
.pv-caret{width:3px;height:22px;border-radius:2px;background:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 20%,transparent);animation:pvPulse 1s ease-in-out infinite}
@keyframes pvPulse{50%{opacity:.45}}
.pv-toolbar{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-top:10px}
.pv-btn{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 9px;border-radius:6px;border:1px solid var(--bg-card-border);background:var(--bg-card);color:var(--text-secondary);font-size:11px;font-weight:600;cursor:pointer;transition:all .12s}
.pv-btn:hover{color:var(--text-primary);border-color:color-mix(in srgb,var(--accent) 40%,var(--bg-card-border))}
.pv-btn.on{color:var(--accent);border-color:color-mix(in srgb,var(--accent) 55%,transparent);background:color-mix(in srgb,var(--accent) 8%,var(--bg-card))}
.pv-presets{display:flex;gap:4px;flex-wrap:wrap}
.pv-pill{height:24px;padding:0 10px;border-radius:12px;border:1px solid var(--bg-card-border);background:transparent;color:var(--text-secondary);font-size:10.5px;font-weight:600;cursor:pointer;transition:all .12s}
.pv-pill:hover{background:var(--bg-hover);color:var(--text-primary)}
.pv-pill.on{background:var(--accent);border-color:var(--accent);color:#fff}
.pv-sep{width:1px;height:18px;background:var(--bg-card-border);margin:0 4px}
.pv-sel{display:inline-flex;align-items:center;gap:6px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--text-muted)}
.pv-sel select{height:26px;font-size:11px;font-weight:600;text-transform:none;letter-spacing:0;padding:0 6px;border-radius:6px;border:1px solid var(--bg-card-border);background:var(--bg-card);color:var(--text-primary)}
.pv-seg{display:inline-flex;padding:2px;border-radius:7px;background:var(--bg-secondary);border:1px solid var(--bg-card-border)}
.pv-seg button{height:22px;padding:0 9px;border:none;border-radius:5px;background:transparent;font-size:10.5px;font-weight:600;color:var(--text-muted);cursor:pointer;transition:all .12s}
.pv-seg button.on{background:var(--bg-card);color:var(--text-primary);box-shadow:var(--shadow-xs)}
.pv-card{overflow:hidden;padding:0}
.pv-head{display:flex;align-items:center;gap:10px;padding:9px 14px;border-bottom:1px solid var(--bg-card-border);background:var(--bg-secondary)}
.pv-title{font-size:12.5px;font-weight:700;color:var(--text-primary)}
.pv-muted{font-size:10.5px;color:var(--text-muted)}
.pv-tie{display:inline-flex;align-items:center;gap:4px;font-size:10px;font-weight:700;padding:2px 8px;border-radius:10px}
.pv-tie.ok{color:var(--success);background:color-mix(in srgb,var(--success) 12%,transparent)}
.pv-tie.warn{color:var(--warning);background:color-mix(in srgb,var(--warning) 14%,transparent)}
.pv-legend{display:inline-flex;align-items:center;gap:4px;font-size:9.5px;font-weight:700;color:var(--text-muted);letter-spacing:.04em}
.pv-legend i{width:8px;height:8px;border-radius:2px;display:inline-block;margin-left:6px}
.pv-legend i.act,.pv-dot.act{background:var(--text-secondary)}
.pv-legend i.fc,.pv-dot.fc{background:var(--accent)}
.pv-legend i.inp{background:color-mix(in srgb,#f5c400 45%,var(--bg-card));border:1px solid color-mix(in srgb,#d4a800 60%,transparent)}
.pv-c.inp{background-color:color-mix(in srgb,#f5c400 20%,var(--bg-card));box-shadow:inset 0 0 0 1px color-mix(in srgb,#d4a800 22%,transparent)}
.pv-c.inp[tabindex]{cursor:cell}
.pv-c.inp[tabindex]:focus{outline:2px solid #d4a800;outline-offset:-2px}
.pv-c.pin{position:relative;font-weight:700}
.pv-c.pin::after{content:"";position:absolute;top:0;right:0;border-style:solid;border-width:0 7px 7px 0;border-color:transparent #d4a800 transparent transparent}
.pv-c.ed{padding:0 2px;outline:2px solid #d4a800;outline-offset:-2px}
.pv-edit{width:100%;min-width:70px;height:24px;border:none;outline:none;background:var(--bg-card);color:var(--text-primary);font:inherit;font-weight:700;text-align:right;padding:0 6px;border-radius:3px}
.pv-c.inp.fc{background-color:color-mix(in srgb,#f5c400 26%,var(--bg-card))}
.pv-r.hov .pv-c.inp,.pv-c.inp.hov{background-color:color-mix(in srgb,#f5c400 34%,var(--bg-card))}
.pv-dot.mix{background:linear-gradient(90deg,var(--text-secondary) 50%,var(--accent) 50%)}
.pv-scroll{overflow:auto;max-height:calc(100vh - 430px);min-height:260px;animation:pvIn .22s var(--ease-out,ease-out)}
@keyframes pvIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
.pv-table{border-collapse:separate;border-spacing:0;font-size:11.5px;min-width:100%}
.pv-table th,.pv-table td{white-space:nowrap}
.pv-corner{position:sticky;left:0;top:0;z-index:4;background:var(--bg-card);border-right:1px solid var(--bg-card-border);border-bottom:1px solid var(--bg-card-border);min-width:280px;max-width:360px;vertical-align:bottom;text-align:left;padding:6px 10px}
.pv-corner-in{display:flex;flex-direction:column;gap:6px}
.pv-corner-label{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--text-muted)}
.pv-corner-tools{display:flex;align-items:center;gap:6px}
.pv-axis-tag{font-size:9px;font-weight:700;color:var(--text-muted);text-transform:uppercase}
.pv-levels{display:inline-flex;border:1px solid var(--bg-card-border);border-radius:5px;overflow:hidden}
.pv-levels button{width:20px;height:18px;border:none;border-right:1px solid var(--bg-card-border);background:var(--bg-secondary);font-size:10px;font-weight:700;color:var(--text-muted);cursor:pointer}
.pv-levels button:last-child{border-right:none}
.pv-levels button:hover{color:var(--text-primary);background:var(--bg-hover)}
.pv-levels button.on{background:var(--accent);color:#fff}
.pv-ch{position:sticky;top:0;z-index:2;background:var(--bg-card);border-bottom:1px solid var(--bg-card-border);border-right:1px solid color-mix(in srgb,var(--bg-card-border) 60%,transparent);padding:6px 10px;font-size:10.5px;font-weight:700;color:var(--text-secondary);text-align:right;transition:background .1s}
.pv-ch.span{text-align:left;color:var(--text-primary);background:var(--bg-secondary)}
.pv-ch.total{background:color-mix(in srgb,var(--text-muted) 7%,var(--bg-card));color:var(--text-primary)}
.pv-ch.grand{background:color-mix(in srgb,var(--accent) 9%,var(--bg-card));color:var(--text-primary)}
.pv-ch.fc:not(.span){box-shadow:inset 0 2px 0 var(--accent)}
.pv-ch.act:not(.span){box-shadow:inset 0 2px 0 var(--text-muted)}
.pv-ch.mix:not(.span){box-shadow:inset 0 2px 0 color-mix(in srgb,var(--accent) 55%,var(--text-muted))}
.pv-ch.hov{background:color-mix(in srgb,var(--accent) 12%,var(--bg-card));color:var(--text-primary)}
.pv-ch-in{display:inline-flex;align-items:center;gap:6px}
.pv-ch:not(.span) .pv-ch-in{justify-content:flex-end;width:100%}
.pv-dot{width:6px;height:6px;border-radius:50%;display:inline-block;flex-shrink:0}
.pv-ob{width:13px;height:13px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;padding:0;border-radius:3px;border:1px solid color-mix(in srgb,var(--text-muted) 70%,transparent);background:var(--bg-card);color:var(--text-secondary);cursor:pointer;transition:all .12s}
.pv-ob:hover{border-color:var(--accent);color:var(--accent);background:color-mix(in srgb,var(--accent) 8%,var(--bg-card));transform:scale(1.08)}
.pv-ob[aria-expanded="true"]{color:var(--accent);border-color:color-mix(in srgb,var(--accent) 60%,transparent)}
.pv-ob-sp{width:13px;flex-shrink:0;display:inline-block}
.pv-rh{position:sticky;left:0;z-index:1;background:var(--bg-card);border-right:1px solid var(--bg-card-border);border-bottom:1px solid color-mix(in srgb,var(--bg-card-border) 55%,transparent);text-align:left;font-weight:500;padding:0;min-width:280px;max-width:360px}
.pv-rh-in{display:flex;align-items:center;gap:7px;height:28px;padding-right:10px;overflow:hidden}
.pv-rh-label{overflow:hidden;text-overflow:ellipsis;color:var(--text-primary)}
.pv-kind{font-size:9px;font-weight:700;padding:1px 5px;border-radius:4px;color:var(--text-muted);background:var(--bg-secondary);border:1px solid var(--bg-card-border)}
.pv-measure-tag{margin-left:auto;font-size:9px;font-weight:600;color:var(--text-muted)}
.pv-c{text-align:right;padding:0 10px;height:28px;border-bottom:1px solid color-mix(in srgb,var(--bg-card-border) 55%,transparent);border-right:1px solid color-mix(in srgb,var(--bg-card-border) 35%,transparent);color:var(--text-primary);background-color:var(--bg-card);background-image:linear-gradient(color-mix(in srgb,var(--accent) calc(var(--heat,0) * 100%),transparent),color-mix(in srgb,var(--accent) calc(var(--heat,0) * 100%),transparent));transition:background-color .1s}
.pv-c.fc{background-color:color-mix(in srgb,var(--accent) 2.5%,var(--bg-card))}
.pv-c.neg{color:var(--text-secondary)}
.pv-c.sub{background-color:color-mix(in srgb,var(--text-muted) 6%,var(--bg-card));font-weight:600}
.pv-c.gt{background-color:color-mix(in srgb,var(--accent) 7%,var(--bg-card));font-weight:700}
.pv-r.parent .pv-rh-label{font-weight:700}
.pv-r.parent .pv-c{font-weight:700}
.pv-r.parent.d0 .pv-rh,.pv-r.parent.d0 .pv-c{border-top:1px solid var(--bg-card-border)}
.pv-r.parent.d0 .pv-rh{box-shadow:inset 3px 0 0 var(--accent)}
.pv-r.parent.d1 .pv-rh{box-shadow:inset 3px 0 0 color-mix(in srgb,var(--accent) 55%,transparent)}
.pv-r.parent.d2 .pv-rh{box-shadow:inset 3px 0 0 color-mix(in srgb,var(--accent) 30%,transparent)}
.pv-r.leaf .pv-rh-label{color:var(--text-secondary)}
.pv-r.grand .pv-rh,.pv-r.grand .pv-c{position:sticky;bottom:0;z-index:1;background-color:color-mix(in srgb,var(--accent) 9%,var(--bg-card));font-weight:800;border-top:2px solid color-mix(in srgb,var(--accent) 45%,var(--bg-card-border));border-bottom:none}
.pv-r.grand .pv-rh{z-index:3}
.pv-r.grand .pv-rh-label{font-weight:800}
.pv-r.hov .pv-rh,.pv-r.hov .pv-c{background-color:color-mix(in srgb,var(--accent) 6%,var(--bg-card))}
.pv-c.hov{background-color:color-mix(in srgb,var(--accent) 6%,var(--bg-card))}
.pv-r.hov .pv-c.hov{background-color:color-mix(in srgb,var(--accent) 16%,var(--bg-card));outline:1px solid color-mix(in srgb,var(--accent) 55%,transparent);outline-offset:-1px}
.pv-foot{display:flex;align-items:center;gap:14px;padding:7px 14px;border-top:1px solid var(--bg-card-border);background:var(--bg-secondary);font-size:10.5px;color:var(--text-secondary)}
`;
