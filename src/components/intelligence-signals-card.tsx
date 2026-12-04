"use client";
import { useState } from "react";
import { ChevronDown, X } from "lucide-react";

interface Document {
  doc_id: string;
  title: string;
  source: string;
  source_ref: string;
  excerpt: string;
  dimensions: string[];
  created_at: string;
}

const SOURCE_COLORS: Record<string, string> = {
  email: "#29B5E8",
  news: "#11567F",
  erp_feed: "#003545",
  upload: "#0891b2",
  brief: "#64748b",
};

// CUSTOMIZE: Replace with customer-specific intelligence signals during Phase 4C.
// Data is inline (not fetched) because SPCS ingress auth intercepts client-side API calls.
const DOCUMENTS: Document[] = [
  { doc_id: "d1", title: "Q3 2026: NBP $709m, +1% — Mainland China drag", source: "brief", source_ref: "Prudential Q3 2026 Business Performance Update", excerpt: "Nine-month new business profit reached $2.09bn (+6% CER). CITIC Prudential Life NBP declined significantly in Q3 after bancassurance expense regulation changes; FY26 Mainland China NBP now expected 10-15% below 2025.", dimensions: ["Health & Protection", "Prudential Malaysia Bhd"], created_at: "2 days ago" },
  { doc_id: "d2", title: "Bancassurance outside China +20% in Q3", source: "news", source_ref: "Prudential Q3 2026 Business Performance Update", excerpt: "Bancassurance outside the Chinese Mainland grew more than 20% in the quarter, led by Standard Chartered and the BSI Syariah partnership in Indonesia. Hong Kong NBP grew double digits on margin despite lower volumes.", dimensions: [""], created_at: "3 days ago" },
  { doc_id: "d3", title: "Mainland China visitors remain the HK growth engine", source: "news", source_ref: "Prudential FY2025 Results Presentation", excerpt: "Cross-border buying by Mainland Chinese visitors continues to be the largest structural driver of Hong Kong new business, alongside a recovering domestic market.", dimensions: [""], created_at: "5 days ago" },
  { doc_id: "d4", title: "Asia medical inflation running ahead of repricing", source: "erp_feed", source_ref: "Swiss Re / regulator commentary", excerpt: "Medical claims inflation of 8-10% across Prudential's ASEAN markets, with heightened supervision of Malaysian medical repricing, keeps pressure on Health & Protection margins.", dimensions: ["", "Prudential Singapore Pte Ltd", "COGS"], created_at: "1 week ago" },
  { doc_id: "d5", title: "Indonesia: MSCI reclassification consultation", source: "email", source_ref: "Prudential Q3 2026 Business Performance Update", excerpt: "MSCI's 15 October 2026 consultation on moving Indonesia from Emerging to Standalone Market adds investment-market volatility; Prudential is monitoring customer sentiment after a soft July-August for agency sales.", dimensions: [""], created_at: "1 week ago" },
];

export function IntelligenceSignalsCard() {
  const [expanded, setExpanded] = useState(false);
  const documents = DOCUMENTS;
  const latest3 = documents.slice(0, 3);

  return (
    <>
      <div className="card expandable-card" style={{ padding: "1rem 1.25rem", cursor: "pointer" }} onClick={() => setExpanded(true)}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h4 style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", textTransform: "uppercase" }}>Intelligence Signals</h4>
          <ChevronDown size={14} style={{ color: "var(--text-muted)" }} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {latest3.map(doc => (
            <div key={doc.doc_id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 9, padding: "1px 6px", borderRadius: 4, background: SOURCE_COLORS[doc.source] || "#64748b", color: "#fff" }}>{doc.source}</span>
              <span style={{ fontSize: 12, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{doc.title}</span>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
          <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{documents.length} documents ingested via Cortex Search</span>
          <span style={{ fontSize: 9, padding: "3px 8px", borderRadius: 4, background: "rgba(41,181,232,0.08)", color: "var(--accent)", fontWeight: 600 }}>Cortex Search + AI_PARSE_DOCUMENT</span>
        </div>
      </div>

      {expanded && (
        <>
          <div onClick={() => setExpanded(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 60 }} />
          <div style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: 720, maxHeight: "80vh", background: "var(--bg-secondary)", border: "1px solid var(--bg-card-border)", borderRadius: 12, zIndex: 65, display: "flex", flexDirection: "column", overflow: "hidden" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1rem 1.5rem", borderBottom: "1px solid var(--bg-card-border)" }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)" }}>Intelligence Signals — Document Corpus</h3>
                <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>Unstructured data ingested and indexed for RAG-powered planning intelligence</p>
              </div>
              <button onClick={() => setExpanded(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}><X size={18} /></button>
            </div>
            <div style={{ padding: "0.75rem 1.5rem", borderBottom: "1px solid var(--bg-card-border)", background: "rgba(41,181,232,0.04)" }}>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <span style={{ fontSize: 10, padding: "3px 8px", borderRadius: 4, background: "rgba(41,181,232,0.12)", color: "var(--accent)", fontWeight: 600 }}>Cortex Search Service</span>
                <span style={{ fontSize: 10, padding: "3px 8px", borderRadius: 4, background: "rgba(41,181,232,0.12)", color: "var(--accent)", fontWeight: 600 }}>AI_PARSE_DOCUMENT (PDF/email extraction)</span>
                <span style={{ fontSize: 10, padding: "3px 8px", borderRadius: 4, background: "rgba(41,181,232,0.12)", color: "var(--accent)", fontWeight: 600 }}>Snowflake Managed Iceberg (document storage)</span>
              </div>
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: "1rem 1.5rem" }}>
              {documents.map(doc => (
                <div key={doc.doc_id} style={{ padding: "12px 14px", background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 8, marginBottom: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: 9, padding: "2px 6px", borderRadius: 4, background: SOURCE_COLORS[doc.source] || "#64748b", color: "#fff", fontWeight: 600 }}>{doc.source}</span>
                    <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{doc.source_ref}</span>
                    <span style={{ fontSize: 10, color: "var(--text-muted)", marginLeft: "auto" }}>{doc.created_at}</span>
                  </div>
                  <h4 style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginBottom: 4 }}>{doc.title}</h4>
                  <p style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.4 }}>{doc.excerpt}</p>
                  {doc.dimensions.length > 0 && (
                    <div style={{ display: "flex", gap: 4, marginTop: 6, flexWrap: "wrap" }}>
                      {doc.dimensions.map(dim => (
                        <span key={dim} style={{ fontSize: 9, padding: "1px 6px", borderRadius: 4, background: "var(--bg-hover)", color: "var(--text-muted)" }}>{dim}</span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );
}
