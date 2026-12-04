"use client";

import { KpiCard } from "./kpi-card";
import { PanelFooter } from "@/components/insureme/panel-footer";
import { useInsureMe, fmtSgd, fmtPct, fmtInt } from "@/lib/insureme/client";

interface CockpitKpi {
  id: string;
  label: string;
  value: string | number;
  unit?: string | null;
  delta: number;
  deltaLabel: string;
  trend: number[];
}

interface CockpitResponse {
  kpis: CockpitKpi[];
}

export function CockpitKpiRow({ query }: { query: string }) {
  const { data, meta, error } = useInsureMe<CockpitResponse>(`/api/insureme/cockpit?${query}`);
  const kpis = data?.kpis ?? [];

  return (
    <div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
          gap: 16,
        }}
      >
        {kpis.map((kpi) => {
          const n = typeof kpi.value === "number" ? kpi.value : null;
          const value =
            n == null ? String(kpi.value)
            : kpi.unit === "S$" ? fmtSgd(n)
            : kpi.unit === "%" ? fmtPct(n)
            : fmtInt(n);
          // Ratio KPIs move in percentage points; a rising loss ratio is bad news.
          const isRatio = kpi.unit === "%";
          const lowerIsBetter = /loss-ratio/.test(kpi.id);
          const good = lowerIsBetter ? kpi.delta < 0 : kpi.delta > 0;
          return (
            <KpiCard
              key={kpi.id}
              label={kpi.label}
              value={value}
              delta={kpi.delta}
              deltaUnit={isRatio ? " pp" : "%"}
              deltaLabel={kpi.deltaLabel}
              sparkData={kpi.trend}
              status={kpi.delta === 0 ? "neutral" : good ? "positive" : "negative"}
              lineage="/api/insureme/cockpit"
            />
          );
        })}
      </div>
      <PanelFooter meta={meta} error={error} />
    </div>
  );
}