// Lineage completeness check: every GET /api route must return an x-sdp-lineage header
// whose trace resolves; reports queries / errors / app-computed per route.
//   node scripts/check-lineage.mjs http://127.0.0.1:8000
import fs from "node:fs";
import path from "node:path";

const base = process.argv[2] || "http://127.0.0.1:8000";
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
  const p = path.join(d, e.name); return e.isDirectory() ? walk(p) : e.name === "route.ts" ? [p] : [];
});
const routes = walk("src/app/api")
  .filter(f => /export\s+const\s+GET\s*=\s*withLineage/.test(fs.readFileSync(f, "utf8")))
  .map(f => "/api/" + path.relative("src/app/api", path.dirname(f)).split(path.sep).join("/"))
  .filter(r => !r.includes("["))
  .sort();

let missing = 0, unresolved = 0;
const rows = [];
for (const r of routes) {
  let res;
  try { res = await fetch(base + r, { signal: AbortSignal.timeout(120000) }); } catch (e) { rows.push([r, "FETCH-FAIL", "", ""]); missing++; continue; }
  await res.text();
  const id = res.headers.get("x-sdp-lineage");
  if (!id) { rows.push([r, res.status, "NO HEADER", ""]); missing++; continue; }
  const t = await fetch(`${base}/api/lineage/trace?id=${id}`).then(x => x.ok ? x.json() : null).catch(() => null);
  if (!t?.data) { rows.push([r, res.status, "TRACE 404", ""]); unresolved++; continue; }
  const d = t.data, errs = d.queries.filter(q => q.error).length;
  rows.push([r, res.status, d.kind, `${d.queries.length} q, ${errs} err, ${d.queries.reduce((a, q) => a + q.rows, 0)} rows, SV: ${d.semanticViews.join(",") || "-"}`]);
}
for (const x of rows) console.log(x.map(String).join("\t"));
const k = s => rows.filter(x => x[2] === s).length;
console.log(`\n${routes.length} GET routes · ${k("snowflake")} snowflake · ${k("app-computed")} app-computed · ${missing} missing header · ${unresolved} unresolved`);
process.exit(missing || unresolved ? 1 : 0);
