import { apiFetch, IS_PAGES } from "@/lib/api-fetch";
import { CURRENCY_CODE } from "./planning-constants";

let sessionId: string | null = null;

function getSessionId(): string {
  if (!sessionId) {
    sessionId = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }
  return sessionId;
}

export async function logEdit(edit: {
  module: string;
  accountCode: string;
  period: string;
  versionId: number;
  previousValue: number;
  newValue: number;
  currency?: string;
  source: "MANUAL" | "AI_SUGGESTION" | "IMPORT" | "CALC_ENGINE" | "ALLOCATION";
  metadata?: Record<string, any>;
}) {
  try {
    if (IS_PAGES) return;
    await apiFetch("/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: edit.source === "AI_SUGGESTION" ? "AI_ACCEPT" : "CELL_EDIT",
        module: edit.module,
        account_code: edit.accountCode,
        period: edit.period,
        version_id: edit.versionId,
        previous_value: edit.previousValue,
        new_value: edit.newValue,
        delta: edit.newValue - edit.previousValue,
        currency: edit.currency || CURRENCY_CODE,
        change_source: edit.source,
        session_id: getSessionId(),
        metadata: edit.metadata,
      }),
    });
  } catch {
    // silently fail — audit is non-blocking
  }
}
