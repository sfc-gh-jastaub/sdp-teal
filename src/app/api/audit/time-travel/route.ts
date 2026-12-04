import { ok, err, serverErr } from "@/lib/api-envelope";
import { NextRequest } from "next/server";

import { withLineage } from "@/lib/lineage";
async function GET_impl(req: NextRequest) {
  try {
    const timestamp = req.nextUrl.searchParams.get("timestamp");
    if (!timestamp) return err("MISSING_PARAM", "timestamp is required");

    // Demo: return mock time-travel diff data
    const data = [
      { account_code: "GROSS_REV", account_name: "Gross Revenue", period: "2026-08", current_value: 279000000, historical_value: 270000000 },
      { account_code: "UNIT_COST", account_name: "Unit Cost (COGS)", period: "2026-08", current_value: 4546, historical_value: 4200 },
      { account_code: "SALARIES", account_name: "Salaries & Benefits", period: "2026-09", current_value: 46090000, historical_value: 43400000 },
      { account_code: "CAPEX_SPEND", account_name: "Capital Expenditure", period: "2026-10", current_value: 32000000, historical_value: 28000000 },
    ];
    return ok(data, { _mock: true, timestamp });
  } catch (e) {
    return serverErr(e);
  }
}

async function POST_impl(req: NextRequest) {
  try {
    const body = await req.json();
    const { timestamp, accountCodes } = body;
    if (!timestamp || !accountCodes?.length) return err("MISSING_PARAM", "timestamp and accountCodes are required");
    // Demo: just confirm the restore
    return ok({ restored: accountCodes.length, timestamp }, { _mock: true });
  } catch (e) {
    return serverErr(e);
  }
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
