"use client";
import { useState, useEffect } from "react";
import { FileText, Search } from "lucide-react";
import { apiFetch } from "@/lib/api-fetch";

interface Document {
  id: string;
  title: string;
  source: string;
  excerpt: string;
  date: string;
}

const SOURCE_COLORS: Record<string, string> = {
  email: "#29B5E8",
  news: "#11567F",
  erp_feed: "#003545",
  upload: "#0891b2",
  brief: "#64748b",
};

export function DocumentBrowser() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    apiFetch<any>("/api/documents")
      .then(data => { if (data) setDocuments(data.documents || data || []); })
      .finally(() => setLoading(false));
  }, []);

  const filtered = documents.filter(doc =>
    doc.title.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) {
    return (
      <div className="card" style={{ padding: "2rem", textAlign: "center", color: "var(--text-muted)" }}>
        Loading documents...
      </div>
    );
  }

  return (
    <div className="card" style={{ padding: "1rem" }}>
      <h4 style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginBottom: 12 }}>
        <FileText size={14} style={{ display: "inline", marginRight: 6, verticalAlign: "middle" }} />
        Documents
      </h4>

      {/* Search input */}
      <div style={{ position: "relative", marginBottom: 12 }}>
        <Search size={14} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search documents..."
          style={{
            width: "100%",
            padding: "8px 10px 8px 32px",
            background: "var(--bg-primary)",
            border: "1px solid var(--bg-card-border)",
            borderRadius: 8,
            color: "var(--text-primary)",
            fontSize: 12,
            outline: "none",
          }}
        />
      </div>

      {/* Document list */}
      <div style={{ maxHeight: 400, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
        {filtered.length === 0 && (
          <div style={{ textAlign: "center", padding: "1.5rem", color: "var(--text-muted)", fontSize: 12 }}>
            No documents found
          </div>
        )}
        {filtered.map(doc => {
          const truncatedExcerpt = doc.excerpt.length > 120
            ? doc.excerpt.slice(0, 120) + "..."
            : doc.excerpt;
          const sourceColor = SOURCE_COLORS[doc.source] || "#64748b";

          return (
            <div
              key={doc.id}
              style={{
                background: "var(--bg-primary)",
                border: "1px solid var(--bg-card-border)",
                borderRadius: 8,
                padding: 12,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>
                  {doc.title}
                </span>
                <span
                  style={{
                    background: sourceColor,
                    color: "#fff",
                    borderRadius: 4,
                    padding: "2px 6px",
                    fontSize: 9,
                    fontWeight: 700,
                    textTransform: "uppercase",
                  }}
                >
                  {doc.source.replace("_", " ")}
                </span>
              </div>
              <p style={{ fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.4, margin: "0 0 6px" }}>
                {truncatedExcerpt}
              </p>
              <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{doc.date}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
