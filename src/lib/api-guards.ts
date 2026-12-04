import { NextRequest, NextResponse } from "next/server";
import type { Role, ModuleId } from "./context";

export function requireRole(role: Role | undefined, allowed: Role[]): NextResponse | null {
  if (!role || !allowed.includes(role)) {
    return NextResponse.json({ error: "Forbidden: insufficient role" }, { status: 403 });
  }
  return null;
}

export function requirePhase(currentPhase: ModuleId, expectedPhase: ModuleId): NextResponse | null {
  if (currentPhase !== expectedPhase) {
    return NextResponse.json({ error: `Conflict: expected phase ${expectedPhase}, got ${currentPhase}` }, { status: 409 });
  }
  return null;
}
