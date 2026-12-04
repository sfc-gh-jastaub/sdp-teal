// ═══════════════════════════════════════════════════════════════
// EDITORIAL — helpers for insight-first storytelling (CFO Cockpit + chat answers).
// Client-safe. Formatting, semantic tones and the narrative → bullets parser
// that turns any existing answer into an editorial one.
// ═══════════════════════════════════════════════════════════════

export type EdTone = "blue" | "gold" | "red" | "green" | "ink" | "violet";

/** Semantic colour per measure: revenue/volume blue, profit/margin gold, adverse red, favourable green */
export function measureTone(label: string): EdTone {
  if (/ebitda|ebit\b|margin|profit|income|earnings|contribution/i.test(label)) return "gold";
  if (/revenue|sales|turnover|bookings|volume|premium|nii|gmv/i.test(label)) return "blue";
  return "ink";
}
export const deltaTone = (d: number, cost = false): EdTone => ((cost ? -d : d) >= 0 ? "green" : "red");

export const TONE_VAR: Record<EdTone, string> = {
  blue: "var(--ed-blue)", gold: "var(--ed-gold)", red: "var(--ed-red)", green: "var(--ed-green)", ink: "var(--ed-ink)", violet: "var(--ed-violet)",
};

/** €12.9M / €357K / €1.25B with a currency symbol; signed variant uses a real minus */
export function fmtMoney(v: number, sym = "€", digits?: number): string {
  const a = Math.abs(v), s = v < 0 ? "−" : "";
  if (a >= 1e9) return `${s}${sym}${(a / 1e9).toFixed(digits ?? 2)}B`;
  if (a >= 1e6) return `${s}${sym}${(a / 1e6).toFixed(digits ?? 1)}M`;
  if (a >= 1e3) return `${s}${sym}${(a / 1e3).toFixed(digits ?? 0)}K`;
  return `${s}${sym}${a.toFixed(0)}`;
}
export const fmtSignedMoney = (v: number, sym = "€", digits?: number) => (v > 0 ? "+" : v < 0 ? "−" : "±") + fmtMoney(Math.abs(v), sym, digits);
export const fmtSignedPct = (v: number, d = 1) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(v).toFixed(d)}%`;

/** Cents of each extra revenue unit that reach profit, e.g. 0.028 → "3¢" */
export function centsPerUnit(profitDelta: number, revDelta: number): string {
  if (!revDelta) return "—";
  return `${Math.round((profitDelta / revDelta) * 100)}¢`;
}

// ─── Narrative → editorial parts (chat answers) ─────────────────
export interface EdBullet { text: string }
export interface EdParts { value?: string; subtitle?: string; bullets: string[]; rest: string[] }

const MONEY_RE = /([+−-]?\s?(?:[€$£¥]|CHF\s?|SEK\s?|NOK\s?|DKK\s?|EUR\s?|USD\s?|GBP\s?)\d[\d,.]*\s?(?:[BMK]|bn|m|k)?\b|[+−-]?\d[\d,.]*\s?(?:[BMK]|bn|m)\b(?:\s?(?:EUR|USD|GBP|SEK|NOK|CHF))?|[+−-]?\d+(?:\.\d+)?\s?(?:%|pp|bp))/;

/** Split "a, b; c and D" on separators outside parentheses */
function splitTopLevel(text: string): string[] {
  const out: string[] = []; let depth = 0, cur = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "(") depth++; else if (ch === ")") depth = Math.max(0, depth - 1);
    if (depth === 0) {
      const rest = text.slice(i);
      const sep = /^(,\s+(?=[A-Z*+−-])|;\s+|\s+and\s+(?=[A-Z*]))/.exec(rest);
      if (sep) { out.push(cur); cur = ""; i += sep[0].length - 1; continue; }
    }
    cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

/** Strip markdown emphasis + leading bullet glyphs */
const clean = (s: string) => s.replace(/^[-•*]\s+/, "").replace(/^\d+\.\s+/, "").trim();

/**
 * Split a free-text narrative into: one headline figure (first money amount in the
 * opening sentence), a subtitle (that sentence), bullets (list items, else the next
 * sentences) and the rest (tables / headers kept as markdown).
 */
export function narrativeToParts(narrative: string): EdParts {
  const lines = narrative.split("\n").map(l => l.trim()).filter(Boolean);
  const rest: string[] = [];
  const listItems: string[] = [];
  const prose: string[] = [];
  for (const l of lines) {
    if (l.startsWith("|") || /^#{1,4}\s/.test(l)) { rest.push(l); continue; }
    if (/^([-•*]|\d+\.)\s+/.test(l)) listItems.push(clean(l));
    else prose.push(l);
  }
  const sentences = prose.join(" ").split(/(?<=[.!?])\s+(?=[A-Z€$£(])/).map(s => s.trim()).filter(Boolean);
  let value: string | undefined, subtitle: string | undefined;
  const leadIdx = sentences.findIndex(s => MONEY_RE.test(s.replace(/\*\*/g, "")));
  if (leadIdx >= 0) {
    const lead = sentences[leadIdx];
    const m = lead.replace(/\*\*/g, "").match(MONEY_RE);
    value = m?.[1]?.replace(/\s+/g, "").replace(/^-/, "−");
    subtitle = lead.replace(/\*\*/g, "");
    sentences.splice(leadIdx, 1);
  }
  let bullets = (listItems.length ? [...sentences.slice(0, 1), ...listItems] : sentences).slice(0, 5);
  // One-sentence answers "X: a, b, c and d" → subtitle X, bullets a…d
  if (!bullets.length && subtitle && subtitle.includes(":")) {
    const i = subtitle.indexOf(":");
    const items = splitTopLevel(subtitle.slice(i + 1)).map(x => x.trim().replace(/\.$/, "")).filter(x => x.length > 3);
    if (items.length >= 2) { bullets = items.slice(0, 5); subtitle = subtitle.slice(0, i).trim() + "."; }
  }
  return { value, subtitle, bullets, rest };
}

/** Tokens of a bullet with signed amounts flagged for colouring */
export function toneTokens(text: string): { t: string; tone?: "pos" | "neg"; bold?: boolean }[] {
  const out: { t: string; tone?: "pos" | "neg"; bold?: boolean }[] = [];
  const re = /(\*\*[^*]+\*\*|[+−-]\s?(?:[€$£]|CHF\s?)?\d[\d,.]*\s?(?:[BMK]|bn|m|%|pp|bp)?)/g;
  let last = 0; let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ t: text.slice(last, m.index) });
    const tok = m[0];
    if (tok.startsWith("**")) {
      const inner = tok.slice(2, -2);
      out.push({ t: inner, bold: true, tone: /^\+/.test(inner) ? "pos" : /^[−-]\s?[€$£\d]/.test(inner) ? "neg" : undefined });
    } else {
      // only treat as signed when preceded by whitespace/start/bracket (not "Q4-2026" or "9+3")
      const prev = text[m.index - 1];
      const signed = m.index === 0 || /[\s(:,]/.test(prev || "");
      out.push({ t: tok, tone: signed ? (tok.startsWith("+") ? "pos" : "neg") : undefined });
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push({ t: text.slice(last) });
  return out;
}

/** Open the global chat panel, optionally asking a question (agent-chat-panel listens) */
export function askAssistant(q?: string) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("sdp-open-chat", { detail: { question: q } }));
}
