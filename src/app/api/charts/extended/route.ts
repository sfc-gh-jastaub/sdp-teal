import { NextResponse } from "next/server";
import { executeQuery } from "@/lib/snowflake";

import { withLineage } from "@/lib/lineage";
// Chart Gallery datasets that no planning card carries: daily postings, commodity price OHLC, group ownership.
// Tables: CHART_DAILY_POSTINGS, CHART_PRICE_OHLC, CHART_ENTITY_NETWORK. Missing tables → empty arrays.
const safe = async <T,>(sql: string): Promise<T[]> => { try { return await executeQuery<T>(sql); } catch { return []; } };

async function GET_impl() {
  const [daily, ohlc, network] = await Promise.all([
    safe<any>(`SELECT TO_CHAR(POST_DATE, 'YYYY-MM-DD') AS D, POSTINGS AS V FROM CHART_DAILY_POSTINGS ORDER BY POST_DATE`),
    safe<any>(`SELECT TO_CHAR(PRICE_DATE, 'YYYY-MM-DD') AS D, OPEN_PX AS O, HIGH_PX AS H, LOW_PX AS L, CLOSE_PX AS C FROM CHART_PRICE_OHLC ORDER BY PRICE_DATE`),
    safe<any>(`SELECT SOURCE AS S, TARGET AS T, OWNERSHIP_PCT AS P, TARGET_TYPE AS K FROM CHART_ENTITY_NETWORK`),
  ]);
  return NextResponse.json({
    daily: daily.map(r => [r.D, Number(r.V)]),
    ohlc: ohlc.map(r => ({ date: r.D, o: Number(r.O), h: Number(r.H), l: Number(r.L), c: Number(r.C) })),
    network: network.map(r => ({ source: r.S, target: r.T, value: Number(r.P), type: r.K })),
  });
}

export const GET = withLineage(GET_impl);
