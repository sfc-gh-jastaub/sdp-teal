import { NextResponse } from "next/server";

import { withLineage } from "@/lib/lineage";
const DOCUMENTS = [
  { doc_id: "d1", title: "Q3 2026: NBP $709m, +1% — Mainland China drag", source: "brief", source_ref: "Prudential Q3 2026 Business Performance Update", excerpt: "Nine-month new business profit reached $2.09bn (+6% CER). CITIC Prudential Life NBP declined significantly in Q3 after bancassurance expense regulation changes; FY26 Mainland China NBP now expected 10-15% below 2025.", dimensions: ["Health & Protection", "Prudential Malaysia Bhd"], created_at: "2 days ago" },
  { doc_id: "d2", title: "Bancassurance outside China +20% in Q3", source: "news", source_ref: "Prudential Q3 2026 Business Performance Update", excerpt: "Bancassurance outside the Chinese Mainland grew more than 20% in the quarter, led by Standard Chartered and the BSI Syariah partnership in Indonesia. Hong Kong NBP grew double digits on margin despite lower volumes.", dimensions: [""], created_at: "3 days ago" },
  { doc_id: "d3", title: "Mainland China visitors remain the HK growth engine", source: "news", source_ref: "Prudential FY2025 Results Presentation", excerpt: "Cross-border buying by Mainland Chinese visitors continues to be the largest structural driver of Hong Kong new business, alongside a recovering domestic market.", dimensions: [""], created_at: "5 days ago" },
  { doc_id: "d4", title: "Asia medical inflation running ahead of repricing", source: "erp_feed", source_ref: "Swiss Re / regulator commentary", excerpt: "Medical claims inflation of 8-10% across Prudential's ASEAN markets, with heightened supervision of Malaysian medical repricing, keeps pressure on Health & Protection margins.", dimensions: ["", "Prudential Singapore Pte Ltd", "COGS"], created_at: "1 week ago" },
  { doc_id: "d5", title: "Indonesia: MSCI reclassification consultation", source: "email", source_ref: "Prudential Q3 2026 Business Performance Update", excerpt: "MSCI's 15 October 2026 consultation on moving Indonesia from Emerging to Standalone Market adds investment-market volatility; Prudential is monitoring customer sentiment after a soft July-August for agency sales.", dimensions: [""], created_at: "1 week ago" },
];

async function GET_impl() {
  return NextResponse.json({ documents: DOCUMENTS, total: DOCUMENTS.length });
}

export const GET = withLineage(GET_impl);
