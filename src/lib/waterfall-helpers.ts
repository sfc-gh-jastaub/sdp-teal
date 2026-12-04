import { apiFetch } from "./api-fetch";
import type { BridgeStep } from "./consolidation-engine";

export async function fetchWaterfallBridge(opts: {
  metric: string;
  version: string;
  groupBy: "bu" | "entity" | "category" | "channel";
  period?: string;
}): Promise<BridgeStep[]> {
  const params = new URLSearchParams({
    metric: opts.metric,
    version: opts.version,
    group_by: opts.groupBy,
  });
  if (opts.period) params.set("period", opts.period);

  const res = await apiFetch<{ data: any[] }>(`/api/cube/waterfall?${params}`);
  if (!res?.data) return [];

  return res.data.map(row => ({
    label: row.STEP_LABEL || row.step_label,
    value: parseFloat(row.STEP_VALUE || row.step_value || 0),
    type: (row.STEP_TYPE || row.step_type) as "positive" | "negative" | "total",
  }));
}
