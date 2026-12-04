import { NextRequest, NextResponse } from "next/server";

import { withLineage } from "@/lib/lineage";
// GET /api/audit/export?format=csv — Export full audit trail for SOX compliance
async function GET_impl(req: NextRequest) {
  const format = req.nextUrl.searchParams.get("format") || "json";

  // In production: SELECT * FROM FACTS.FACT_PLAN_ENTRY_HISTORY ORDER BY changed_at DESC
  const entries = [
    { changed_at: "2026-08-03T11:00:00Z", changed_by: "fpa.director", module: "revenue", account_code: "GROSS_REV", dim_primary: "Health & Protection", period: "202608", amount_before: 279000000, amount_after: 282000000, input_method: "METHOD", change_reason: "Q3 reforecast: method SMA applied" },
    { changed_at: "2026-08-02T15:00:00Z", changed_by: "cfo", module: "capex", account_code: "CAPEX_SPEND", dim_primary: "", period: "202610", amount_before: 28000000, amount_after: 32000000, input_method: "MANUAL", change_reason: "Board approved additional USD 4M for Prudential Malaysia Bhd facility expansion" },
    { changed_at: "2026-08-01T10:30:00Z", changed_by: "revenue.lead", module: "revenue", account_code: "GROSS_REV", dim_primary: "", period: "202609", amount_before: 95000000, amount_after: 100800000, input_method: "AI_ACCEPTED", change_reason: "Demand recovery +22% (Cortex signal)" },
  ];

  if (format === "csv") {
    const header = "Changed At,Changed By,Module,Account,Entity,Period,Before,After,Method,Reason\n";
    const rows = entries.map(e => `${e.changed_at},${e.changed_by},${e.module},${e.account_code},${e.dim_primary},${e.period},${e.amount_before},${e.amount_after},${e.input_method},"${e.change_reason}"`).join("\n");
    return new NextResponse(header + rows, { headers: { "Content-Type": "text/csv", "Content-Disposition": "attachment; filename=fdf_audit_export.csv" } });
  }

  return NextResponse.json({ entries, total: entries.length, exported_at: new Date().toISOString() });
}

export const GET = withLineage(GET_impl);
