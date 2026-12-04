"use client";
import { fyLabel, fyPeriods, monthLabel } from "@/lib/version-time";
import { useState, useRef, useEffect, useMemo } from "react";
import { usePlanning, LEGAL_ENTITIES, BUSINESS_UNITS, PRODUCT_LINES, REGIONS, CHANNELS, BU_PRODUCTS, PRODUCT_BU, ENTITY_REGION, REGION_ENTITY, CATEGORY_BRANDS } from "@/lib/planning-context";
import { DIM_1_LABEL, DIM_1_ALL_LABEL, DIM_2_LABEL, DIM_2_ALL_LABEL, DIM_3_LABEL, DIM_3_ALL_LABEL, DIM_4_LABEL, DIM_4_ALL_LABEL, DIM_5_LABEL, DIM_5_ALL_LABEL } from "@/lib/planning-constants";
import { isAll } from "@/lib/data-cube";

export function DimensionSelectors({ lockVersion }: { showChannel?: boolean; lockVersion?: number }) {
  const {
    selectedEntities, setSelectedEntities,
    selectedBusinessUnits, setSelectedBusinessUnits,
    selectedProducts, setSelectedProducts,
    selectedRegions, setSelectedRegions,
    selectedChannels, setSelectedChannels,
    selectedVersion, setSelectedVersion,
  } = usePlanning();

  // ─── Cascading filter logic ────────────────────────────────
  // BU→Product: when BUs selected, only show their child products.
  // Uses BU_PRODUCTS membership (a product may belong to several BUs, e.g. a category shared by formats).
  const availableProducts = useMemo(() => {
    const allProducts = PRODUCT_LINES.filter(p => p !== "ALL");
    if (isAll(selectedBusinessUnits)) return allProducts;
    const buList = selectedBusinessUnits.filter(b => b !== "ALL");
    const allowed = new Set(buList.flatMap(bu => BU_PRODUCTS[bu] || []));
    return allProducts.filter(p => allowed.has(p));
  }, [selectedBusinessUnits]);

  // Product→BU: when products selected, constrain BU to those that carry any selected product
  const availableBUs = useMemo(() => {
    const allBUs = BUSINESS_UNITS.filter(b => b !== "ALL");
    if (isAll(selectedProducts)) return allBUs;
    const productList = selectedProducts.filter(p => p !== "ALL");
    return allBUs.filter(bu => (BU_PRODUCTS[bu] || []).some(p => productList.includes(p)));
  }, [selectedProducts]);

  // Entity↔Region and Product↔Region constraints only apply when the mapping actually partitions
  // the 4th dimension (each entity/product sits in one region). When every entity/product maps to a
  // single region (e.g. all trade nationally), the 4th dimension is independent and is not constrained.
  const regionValues = REGIONS.filter(r => r !== "ALL");
  const entityRegionPartitions = new Set(Object.values(ENTITY_REGION)).size > 1 && Object.values(ENTITY_REGION).every(r => regionValues.includes(r));
  const productRegionPartitions = Object.keys(CATEGORY_BRANDS).filter(r => regionValues.includes(r)).length > 1;

  const availableEntities = useMemo(() => {
    const allEntities = LEGAL_ENTITIES.filter(e => e !== "ALL");
    if (isAll(selectedRegions) || !entityRegionPartitions) return allEntities;
    const regionList = selectedRegions.filter(r => r !== "ALL");
    return allEntities.filter(e => {
      const r = ENTITY_REGION[e];
      return r && regionList.includes(r);
    });
  }, [selectedRegions, entityRegionPartitions]);

  const availableRegions = useMemo(() => {
    const allCategories = REGIONS.filter(r => r !== "ALL");
    if (isAll(selectedProducts) || !productRegionPartitions) return allCategories;
    const brandList = selectedProducts.filter(p => p !== "ALL");
    return allCategories.filter(cat => {
      const brands = CATEGORY_BRANDS[cat];
      return brands && brands.some(b => brandList.includes(b));
    });
  }, [selectedProducts, productRegionPartitions]);

  // Auto-clear invalid selections when available options change
  useEffect(() => {
    if (isAll(selectedProducts)) return;
    const valid = selectedProducts.filter(p => p === "ALL" || availableProducts.includes(p));
    if (valid.length === 0) setSelectedProducts(["ALL"]);
    else if (valid.length !== selectedProducts.length) setSelectedProducts(valid);
  }, [availableProducts]);

  useEffect(() => {
    if (isAll(selectedBusinessUnits)) return;
    const valid = selectedBusinessUnits.filter(b => b === "ALL" || availableBUs.includes(b));
    if (valid.length === 0) setSelectedBusinessUnits(["ALL"]);
    else if (valid.length !== selectedBusinessUnits.length) setSelectedBusinessUnits(valid);
  }, [availableBUs]);

  useEffect(() => {
    if (isAll(selectedEntities)) return;
    const valid = selectedEntities.filter(e => e === "ALL" || availableEntities.includes(e));
    if (valid.length === 0) setSelectedEntities(["ALL"]);
    else if (valid.length !== selectedEntities.length) setSelectedEntities(valid);
  }, [availableEntities]);

  useEffect(() => {
    if (isAll(selectedRegions)) return;
    const valid = selectedRegions.filter(r => r === "ALL" || availableRegions.includes(r));
    if (valid.length === 0) setSelectedRegions(["ALL"]);
    else if (valid.length !== selectedRegions.length) setSelectedRegions(valid);
  }, [availableRegions]);

  return (
    <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
      <MultiSelectDimension
        label={DIM_1_LABEL}
        allOptions={availableEntities}
        selected={selectedEntities}
        onChange={setSelectedEntities}
        allLabel={DIM_1_ALL_LABEL}
      />

      <MultiSelectDimension
        label={DIM_2_LABEL}
        allOptions={availableBUs}
        selected={selectedBusinessUnits}
        onChange={setSelectedBusinessUnits}
        allLabel={DIM_2_ALL_LABEL}
      />

      <MultiSelectDimension
        label={DIM_3_LABEL}
        allOptions={availableProducts}
        selected={selectedProducts}
        onChange={setSelectedProducts}
        allLabel={DIM_3_ALL_LABEL}
      />

      <MultiSelectDimension
        label={DIM_4_LABEL}
        allOptions={availableRegions}
        selected={selectedRegions}
        onChange={setSelectedRegions}
        allLabel={DIM_4_ALL_LABEL}
      />

      <MultiSelectDimension
        label={DIM_5_LABEL}
        allOptions={CHANNELS.filter(c => c !== "ALL")}
        selected={selectedChannels}
        onChange={setSelectedChannels}
        allLabel={DIM_5_ALL_LABEL}
      />

      <VersionDimension
          selected={selectedVersion}
          onChange={setSelectedVersion}
          lockVersion={lockVersion}
        />

      <TimeDimension />
    </div>
  );
}

// ─── Time Dimension (Fiscal Year + Period range) — independent of Version ──

const selStyle: React.CSSProperties = {
  background: "rgba(30,95,160,0.05)", border: "1.5px solid var(--accent)", borderRadius: 6,
  padding: "4px 6px", color: "var(--accent)", fontSize: 12, fontWeight: 600, cursor: "pointer",
};

function TimeDimension() {
  const { selectedYear, setSelectedYear, periodFrom, periodTo, setPeriodRange, years, closePeriod } = usePlanning();
  const months = fyPeriods(selectedYear);
  const toMonths = [...months, ...fyPeriods(selectedYear + 1)].filter(p => p >= periodFrom);
  const tag = (p: string) => (closePeriod && p <= closePeriod ? "ACT" : "FCST");
  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
        <span style={{ fontSize: 9, fontWeight: 600, color: "var(--text-muted)", letterSpacing: "0.4px", textTransform: "uppercase" }}>Fiscal Year</span>
        <select aria-label="Fiscal year" value={selectedYear} onChange={e => setSelectedYear(Number(e.target.value))} style={{ ...selStyle, minWidth: 84 }}>
          {years.map(y => <option key={y} value={y}>{fyLabel(y)}</option>)}
        </select>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
        <span style={{ fontSize: 9, fontWeight: 600, color: "var(--text-muted)", letterSpacing: "0.4px", textTransform: "uppercase" }}>Period</span>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <select aria-label="Period from" value={periodFrom} onChange={e => setPeriodRange(e.target.value, periodTo)} style={selStyle}>
            {months.map(p => <option key={p} value={p}>{monthLabel(p)} · {tag(p)}</option>)}
          </select>
          <span style={{ fontSize: 11, color: "var(--text-muted)" }}>–</span>
          <select aria-label="Period to" value={periodTo} onChange={e => setPeriodRange(periodFrom, e.target.value)} style={selStyle}>
            {toMonths.map(p => <option key={p} value={p}>{monthLabel(p)} · {tag(p)}</option>)}
          </select>
        </div>
      </div>
    </>
  );
}

// ─── Version Dimension (single-select, styled like multi-select dropdowns) ──

function VersionDimension({ selected, onChange, lockVersion }: { selected: number; onChange: (v: number) => void; lockVersion?: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { versions } = usePlanning();
  const activeVersion = versions.find(v => v.id === (lockVersion || selected));
  const displayLabel = activeVersion?.label || "Select Version";

  useEffect(() => {
    if (!open) return;
    const handle = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [open]);

  return (
    <div ref={ref} style={{ position: "relative", display: "flex", flexDirection: "column", gap: 3 }}>
      <span style={{ fontSize: 9, fontWeight: 600, color: "var(--text-muted)", letterSpacing: "0.4px", textTransform: "uppercase" }}>
        Version
      </span>
      <button
        onClick={() => !lockVersion && setOpen(!open)}
        style={{
          background: "rgba(30,95,160,0.05)",
          border: "1.5px solid var(--accent)",
          borderRadius: 6,
          padding: "5px 10px",
          color: "var(--accent)",
          fontSize: 12,
          fontWeight: 600,
          cursor: lockVersion ? "default" : "pointer",
          minWidth: 130,
          textAlign: "left",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
          opacity: lockVersion ? 0.7 : 1,
        }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{displayLabel}</span>
        {!lockVersion && <span style={{ fontSize: 10, opacity: 0.6 }}>▾</span>}
        {lockVersion && <span style={{ fontSize: 10, opacity: 0.6 }}>🔒</span>}
      </button>

      {open && !lockVersion && (
        <div style={{
          position: "absolute",
          top: "100%",
          left: 0,
          marginTop: 4,
          background: "var(--bg-card)",
          border: "1px solid var(--bg-card-border)",
          borderRadius: 8,
          padding: "6px 0",
          minWidth: 220,
          maxHeight: 260,
          overflowY: "auto",
          zIndex: 100,
          boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
        }}>
          {versions.map(v => (
            <div
              key={v.id}
              onClick={() => { onChange(v.id); setOpen(false); }}
              style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                padding: "7px 12px", cursor: "pointer", fontSize: 12,
                color: v.id === selected ? "var(--accent)" : "var(--text-secondary)",
                fontWeight: v.id === selected ? 600 : 400,
                background: v.id === selected ? "rgba(30,95,160,0.06)" : "transparent",
              }}
            >
              <span>{v.label}</span>
              {v.locked && <span style={{ fontSize: 9, color: "var(--text-muted)" }}>🔒</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Multi-Select Popover Component ───────────────────────────

function MultiSelectDimension({ label, allOptions, selected, onChange, allLabel }: {
  label: string;
  allOptions: string[];
  selected: string[];
  onChange: (v: string[]) => void;
  allLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handle = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [open]);

  const allSelected = isAll(selected);
  const count = allSelected ? allOptions.length : selected.filter(s => s !== "ALL").length;
  const total = allOptions.length;

  const displayLabel = allSelected
    ? allLabel
    : count === 1
      ? selected.find(s => s !== "ALL") || allLabel
      : `${count} of ${total} selected`;

  const handleToggle = (option: string) => {
    if (allSelected) {
      onChange([option]);
    } else {
      const current = selected.filter(s => s !== "ALL");
      if (current.includes(option)) {
        const next = current.filter(s => s !== option);
        onChange(next.length === 0 ? ["ALL"] : next);
      } else {
        const next = [...current, option];
        onChange(next.length === total ? ["ALL"] : next);
      }
    }
  };

  const handleSelectAll = () => {
    onChange(["ALL"]);
  };

  const isChecked = (option: string) => allSelected || selected.includes(option);

  return (
    <div ref={ref} style={{ position: "relative", display: "flex", flexDirection: "column", gap: 3 }}>
      <span style={{ fontSize: 9, fontWeight: 600, color: "var(--text-muted)", letterSpacing: "0.4px", textTransform: "uppercase" }}>
        {label}
      </span>
      <button
        onClick={() => setOpen(!open)}
        style={{
          background: !allSelected ? "rgba(30,95,160,0.05)" : "var(--bg-card)",
          border: !allSelected ? "1.5px solid var(--accent)" : "1px solid var(--bg-card-border)",
          borderRadius: 6,
          padding: "5px 10px",
          color: !allSelected ? "var(--accent)" : "var(--text-primary)",
          fontSize: 12,
          fontWeight: !allSelected ? 600 : 400,
          cursor: "pointer",
          minWidth: 130,
          textAlign: "left",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
        }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{displayLabel}</span>
        <span style={{ fontSize: 10, opacity: 0.6 }}>▾</span>
      </button>

      {open && (
        <div style={{
          position: "absolute",
          top: "100%",
          left: 0,
          marginTop: 4,
          background: "var(--bg-card)",
          border: "1px solid var(--bg-card-border)",
          borderRadius: 8,
          padding: "6px 0",
          minWidth: 200,
          maxHeight: 260,
          overflowY: "auto",
          zIndex: 100,
          boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
        }}>
          {/* Select All */}
          <label style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 12px", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "var(--text-primary)", borderBottom: "1px solid var(--bg-card-border)", marginBottom: 4 }}>
            <input
              type="checkbox"
              checked={allSelected}
              onChange={handleSelectAll}
              style={{ accentColor: "var(--accent)", width: 14, height: 14 }}
            />
            Select All
          </label>

          {/* Individual options */}
          {allOptions.map(option => (
            <label key={option} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 12px", cursor: "pointer", fontSize: 12, color: "var(--text-secondary)" }}>
              <input
                type="checkbox"
                checked={isChecked(option)}
                onChange={() => handleToggle(option)}
                style={{ accentColor: "var(--accent)", width: 14, height: 14 }}
              />
              {option}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
