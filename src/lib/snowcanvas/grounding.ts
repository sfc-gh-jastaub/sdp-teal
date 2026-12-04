// "No invented numbers" check for Cortex answers: every figure in the answer must match a value
// in the inputs (or a difference / ratio of two input values) within rounding tolerance.

function collect(x: any, out: number[]) {
  if (typeof x === "number" && Number.isFinite(x)) out.push(x);
  else if (Array.isArray(x)) x.forEach(v => collect(v, out));
  else if (x && typeof x === "object") Object.values(x).forEach(v => collect(v, out));
}

/** Numbers mentioned in text, in absolute units ("€9.6M" → 9.6e6, "−2.1%" → -2.1, "1,234" → 1234). */
export function mentioned(text: string): { raw: string; v: number; pct: boolean; step: number }[] {
  const out: { raw: string; v: number; pct: boolean; step: number }[] = [];
  const re = /([+\-−]?)\s?€?\s?(\d{1,3}(?:[,.]\d{3})+|\d+(?:\.\d+)?)\s?(bn|b|m|k|%|pp)?(?![\w-])/gi;
  for (const m of text.matchAll(re)) {
    let n = Number(m[2].replace(/,(?=\d{3})/g, "").replace(/\.(?=\d{3}(\D|$))/g, ""));
    if (!Number.isFinite(n)) continue;
    const u = (m[3] || "").toLowerCase();
    if (!u && (n <= 31 || (n >= 1990 && n <= 2035))) continue;   // days, months, quarters, years
    const dec = (m[2].match(/\.(\d+)$/)?.[1].length) ?? 0, mult = u === "m" ? 1e6 : u === "k" ? 1e3 : u === "b" || u === "bn" ? 1e9 : 1;
    n *= mult;
    out.push({ raw: m[0].trim(), v: m[1] && m[1] !== "+" ? -n : n, pct: u === "%" || u === "pp", step: Math.pow(10, -dec) * mult }); // step = displayed precision
  }
  return out;
}

export function ungrounded(text: string, inputs: unknown): string[] {
  const base: number[] = []; collect(inputs, base);
  const vals = [...new Set(base.filter(v => v !== 0).map(v => +v.toPrecision(8)))].sort((a, b) => Math.abs(b) - Math.abs(a)).slice(0, 60);
  const cand: number[] = [...vals];
  for (let i = 0; i < vals.length; i++) for (let j = 0; j < vals.length; j++) if (i !== j) {
    cand.push(vals[i] - vals[j]);
    if (vals[j]) { cand.push((vals[i] / vals[j]) * 100, (vals[i] / vals[j] - 1) * 100); }
  }
  const near = (x: number, pct: boolean, step: number) => cand.some(c => {
    const tol = Math.max(step * 0.51, pct ? 0.15 : Math.max(Math.abs(c) * 0.012, Math.abs(x) * 0.012, 0.6));
    return Math.abs(Math.abs(c) - Math.abs(x)) <= tol;
  });
  return mentioned(text).filter(m => !near(m.v, m.pct, m.step)).map(m => m.raw);
}
