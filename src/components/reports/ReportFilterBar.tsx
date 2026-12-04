"use client";
import { useReportFilter } from "@/lib/report-filter";

interface ReportFilterBarProps {
  showCompareVersion?: boolean;
}

export function ReportFilterBar({ showCompareVersion = false }: ReportFilterBarProps) {
  const { filter, setFilter, versionOptions, periodOptions, dimPrimaryOptions, dimSecondaryOptions, dimTertiaryOptions, dimQuaternaryOptions, loading } = useReportFilter();

  if (loading) return <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Loading filters...</div>;

  const chipStyle: React.CSSProperties = {
    background: "transparent", border: "none", fontSize: 12, color: "var(--text-secondary)",
    cursor: "pointer", padding: "4px 8px", borderRadius: 4, display: "inline-flex", alignItems: "center", gap: 4,
  };
  const selectStyle: React.CSSProperties = {
    background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 4,
    fontSize: 12, color: "var(--text-primary)", padding: "4px 8px", cursor: "pointer",
  };

  return (
    <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center", flexWrap: "wrap" }}>
      {/* Version */}
      <select
        value={filter.versionId}
        onChange={(e) => {
          const opt = versionOptions.find((o) => o.code === e.target.value);
          setFilter({ versionId: parseInt(e.target.value), versionName: opt?.label || "" });
        }}
        style={selectStyle}
      >
        {versionOptions.map((v) => (
          <option key={v.code} value={v.code}>{v.label}</option>
        ))}
      </select>

      {/* Compare Version (optional) */}
      {showCompareVersion && (
        <select
          value={filter.compareVersionId ?? "PY"}
          onChange={(e) => setFilter({ compareVersionId: e.target.value === "PY" ? null : parseInt(e.target.value) })}
          style={selectStyle}
        >
          <option value="PY">vs Prior Year</option>
          {versionOptions.map((v) => (
            <option key={v.code} value={v.code}>vs {v.label}</option>
          ))}
        </select>
      )}

      {/* Period */}
      <select value={filter.period} onChange={(e) => setFilter({ period: e.target.value })} style={selectStyle}>
        {periodOptions.map((p) => (
          <option key={p.code} value={p.code}>{p.label}</option>
        ))}
      </select>

      {/* View Mode */}
      <select value={filter.viewMode} onChange={(e) => setFilter({ viewMode: e.target.value as any })} style={selectStyle}>
        <option value="PERIODIC">Periodic</option>
        <option value="YTD">YTD</option>
        <option value="FULL_YEAR">Full Year</option>
      </select>

      {/* dim_primary */}
      <select value={filter.dimPrimary} onChange={(e) => setFilter({ dimPrimary: e.target.value })} style={selectStyle}>
        <option value="ALL">All Entities</option>
        {dimPrimaryOptions.map((d) => (
          <option key={d.code} value={d.code}>{d.label}</option>
        ))}
      </select>

      {/* dim_secondary — Business Unit */}
      <select value={filter.dimSecondary} onChange={(e) => setFilter({ dimSecondary: e.target.value })} style={selectStyle}>
        <option value="ALL">All BUs</option>
        {dimSecondaryOptions.map((d) => (
          <option key={d.code} value={d.code}>{d.label}</option>
        ))}
      </select>

      {/* dim_tertiary — Product Family */}
      {dimTertiaryOptions.length > 0 && (
        <select value={filter.dimTertiary} onChange={(e) => setFilter({ dimTertiary: e.target.value })} style={selectStyle}>
          <option value="ALL">All Products</option>
          {dimTertiaryOptions.map((d) => (
            <option key={d.code} value={d.code}>{d.label}</option>
          ))}
        </select>
      )}


      {/* dim_quaternary */}
      {dimQuaternaryOptions.length > 0 && (
        <select value={filter.dimQuaternary} onChange={(e) => setFilter({ dimQuaternary: e.target.value })} style={selectStyle}>
          <option value="ALL">All Grades</option>
          {dimQuaternaryOptions.map((d) => (
            <option key={d.code} value={d.code}>{d.label}</option>
          ))}
        </select>
      )}
    </div>
  );
}
