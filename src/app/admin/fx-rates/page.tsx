"use client";
import { useState, useRef } from "react";
import { FxRateGrid } from "@/components/FxRateGrid";
import { apiFetch } from "@/lib/api-fetch";

export default function FxRatesPage() {
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleCSVUpload = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) return;

    setUploading(true);
    setUploadResult(null);
    try {
      const text = await file.text();
      const lines = text.trim().split("\n");
      if (lines.length < 2) {
        setUploadResult("Error: CSV must have a header row and at least one data row");
        return;
      }

      // Parse CSV: from,to,type,period,rate[,source]
      const header = lines[0].toLowerCase().split(",").map((h) => h.trim());
      const fromIdx = header.indexOf("from");
      const toIdx = header.indexOf("to");
      const typeIdx = header.indexOf("type");
      const periodIdx = header.indexOf("period");
      const rateIdx = header.indexOf("rate");
      const sourceIdx = header.indexOf("source");

      if (fromIdx < 0 || toIdx < 0 || typeIdx < 0 || periodIdx < 0 || rateIdx < 0) {
        setUploadResult("Error: CSV must have columns: from, to, type, period, rate (optional: source)");
        return;
      }

      const rates = [];
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(",").map((c) => c.trim());
        if (cols.length < 5) continue;
        const rate = parseFloat(cols[rateIdx]);
        if (isNaN(rate) || rate <= 0) continue;
        rates.push({
          fromCurrency: cols[fromIdx].toUpperCase(),
          toCurrency: cols[toIdx].toUpperCase(),
          rateTypeId: cols[typeIdx].toUpperCase(),
          periodKey: cols[periodIdx],
          rate,
          source: sourceIdx >= 0 ? cols[sourceIdx] || "CSV_UPLOAD" : "CSV_UPLOAD",
        });
      }

      if (rates.length === 0) {
        setUploadResult("Error: No valid rates found in CSV");
        return;
      }

      const data = await apiFetch<{ inserted: number; total: number }>("/api/fx/rates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rates }),
      });

      setUploadResult(`Uploaded ${data?.inserted ?? 0} of ${data?.total ?? 0} rates`);
      setRefreshKey((k) => k + 1);
    } catch (e: any) {
      setUploadResult(`Error: ${e.message}`);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div>
        <h1 style={{ font: "var(--font-heading)", color: "var(--text-primary)", margin: 0 }}>FX Rate Management</h1>
        <p style={{ font: "var(--font-body)", color: "var(--text-muted)", marginTop: 4 }}>
          Manage exchange rates for multi-currency translation. Rates are used by the currency engine to translate plan data into reporting currencies.
        </p>
      </div>

      {/* Bulk Upload Card */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", margin: "0 0 8px" }}>Bulk Upload</h2>
        <p style={{ fontSize: 12, color: "var(--text-secondary)", margin: "0 0 12px" }}>
          Upload FX rates from a CSV file. Required columns: <code style={{ fontSize: 11, background: "#f1f5f9", padding: "1px 4px", borderRadius: 2 }}>from, to, type, period, rate</code>. Optional: <code style={{ fontSize: 11, background: "#f1f5f9", padding: "1px 4px", borderRadius: 2 }}>source</code>.
        </p>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input ref={fileRef} type="file" accept=".csv" style={{ fontSize: 12 }} />
          <button
            onClick={handleCSVUpload}
            disabled={uploading}
            style={{
              background: "#1E5FA0", color: "#fff", border: "none", borderRadius: 6,
              padding: "6px 16px", fontSize: 12, fontWeight: 600, cursor: uploading ? "wait" : "pointer",
              opacity: uploading ? 0.7 : 1,
            }}
          >
            {uploading ? "Uploading..." : "Upload CSV"}
          </button>
          {uploadResult && (
            <span style={{ fontSize: 12, color: uploadResult.startsWith("Error") ? "var(--error)" : "var(--success)" }}>
              {uploadResult}
            </span>
          )}
        </div>
      </div>

      {/* Rate Grid Card */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", margin: "0 0 12px" }}>Exchange Rates</h2>
        <FxRateGrid key={refreshKey} onRateChange={() => setRefreshKey((k) => k + 1)} />
      </div>

      {/* Rate Types Reference */}
      <div style={{ background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, padding: 20 }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", margin: "0 0 8px" }}>Rate Types</h2>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 12 }}>
          <div style={{ padding: 8, background: "#dbeafe", borderRadius: 4 }}>
            <strong style={{ color: "#1e40af" }}>CLOSING</strong>
            <p style={{ margin: "4px 0 0", color: "#1e40af" }}>Period-end spot rate. Used for BS monetary items (cash, receivables, payables, debt).</p>
          </div>
          <div style={{ padding: 8, background: "#dcfce7", borderRadius: 4 }}>
            <strong style={{ color: "#166534" }}>AVERAGE</strong>
            <p style={{ margin: "4px 0 0", color: "#166534" }}>Period average rate. Used for IS items and CF operating/investing/financing flows.</p>
          </div>
          <div style={{ padding: 8, background: "#fef3c7", borderRadius: 4 }}>
            <strong style={{ color: "#92400e" }}>HISTORICAL</strong>
            <p style={{ margin: "4px 0 0", color: "#92400e" }}>Rate at origination. Used for BS non-monetary items (PP&E, equity) and opening balances.</p>
          </div>
          <div style={{ padding: 8, background: "#f3e8ff", borderRadius: 4 }}>
            <strong style={{ color: "#6b21a8" }}>BUDGET</strong>
            <p style={{ margin: "4px 0 0", color: "#6b21a8" }}>Plan-locked rates fixed at version creation. Used for budget variance analysis.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
