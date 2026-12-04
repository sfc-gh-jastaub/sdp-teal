"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Merged into Calculation Maintenance (/admin-calc). Kept as a redirect for old links.
export default function FormulaEditorRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace("/admin-calc?tab=library"); }, [router]);
  return <div style={{ padding: 24, fontSize: 12, color: "var(--text-muted)" }}>Opening Calculation Maintenance…</div>;
}
