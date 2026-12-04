import { NextRequest, NextResponse } from "next/server";

import { withLineage } from "@/lib/lineage";
let currentPhaseIndex = 0;
const PHASES = ["investment_targets", "organic_rd", "ma_integration", "talent_planning", "cloud_infra", "portfolio_consolidation"];

async function GET_impl() {
  return NextResponse.json({ currentPhase: PHASES[currentPhaseIndex], phaseIndex: currentPhaseIndex, totalPhases: PHASES.length });
}

async function POST_impl(req: NextRequest) {
  const { action } = await req.json();
  if (action === "advance") {
    if (currentPhaseIndex < PHASES.length - 1) currentPhaseIndex++;
    return NextResponse.json({ currentPhase: PHASES[currentPhaseIndex], phaseIndex: currentPhaseIndex });
  }
  if (action === "reset") {
    currentPhaseIndex = 0;
    return NextResponse.json({ currentPhase: PHASES[currentPhaseIndex], phaseIndex: currentPhaseIndex });
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

export const GET = withLineage(GET_impl);
export const POST = withLineage(POST_impl);
