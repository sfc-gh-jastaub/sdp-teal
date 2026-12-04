"use client";
import { Download } from "lucide-react";
import type { CalculationResult } from "@/lib/simulator/types";

interface Props {
  result: CalculationResult;
}

export function ExportButton({ result }: Props) {
  const exportCSV = () => {
    const header = "Category,Sub-Category,Monthly Credits,Credit Type,Monthly Cost ($),Annual Cost ($),% of Total";
    const rows = result.breakdown.map(r =>
      [r.category, r.subCategory, Math.round(r.monthlyCredits), r.creditType, Math.round(r.monthlyCost), Math.round(r.annualCost), r.percentOfTotal.toFixed(1)].join(",")
    );
    const summary = [
      "",
      "Summary",
      `Total Monthly Platform Credits,${result.totalMonthlyPlatformCredits}`,
      `Total Monthly AI Credits,${result.totalMonthlyAICredits}`,
      `Total Monthly Storage Credits,${result.totalMonthlyStorageCredits}`,
      `Marketplace Monthly Cost ($),${result.marketplaceMonthlyCost}`,
      `Total Monthly Cost ($),${result.totalMonthlyCost}`,
      `Total Annual Cost ($),${result.totalAnnualCost}`,
    ];
    const csv = [header, ...rows, ...summary].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fdf-consumption-estimate-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <button
      onClick={exportCSV}
      style={{
        display: "flex", alignItems: "center", gap: 6,
        background: "var(--bg-primary)", border: "1px solid var(--bg-card-border)", borderRadius: 6,
        padding: "6px 14px", fontSize: 12, fontWeight: 600, color: "var(--text-primary)", cursor: "pointer",
      }}
    >
      <Download size={13} />
      Export CSV
    </button>
  );
}
