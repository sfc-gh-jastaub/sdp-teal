// ═══════════════════════════════════════════════════════════════
// v5.0 W5: Client-Side Webhook Dispatcher
// Triggers webhook dispatch for UI-initiated events.
// Server-side events (calc complete, import) are handled by procs.
// ═══════════════════════════════════════════════════════════════

import { apiFetch } from "@/lib/api-fetch";

export type WebhookEventType =
  | "PLAN_SUBMITTED"
  | "PLAN_APPROVED"
  | "PLAN_REJECTED"
  | "VERSION_CREATED"
  | "PERIOD_LOCKED"
  | "CALC_COMPLETED"
  | "ACTUALS_IMPORTED"
  | "THRESHOLD_EXCEEDED"
  | "AI_SUGGESTION_BATCH";

export async function dispatchWebhookEvent(
  eventType: WebhookEventType,
  payload: Record<string, unknown>
): Promise<void> {
  try {
    // Fire-and-forget: call server-side proc via API
    await apiFetch("/api/webhooks/dispatch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventType, payload }),
    });
  } catch (err) {
    // Non-critical: log but don't block the UI action
    console.warn("[WEBHOOK] Dispatch failed for", eventType, err);
  }
}
