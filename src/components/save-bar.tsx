"use client";
import { useState } from "react";

interface SaveBarProps {
  dirtyCount: number;
  versionName: string;
  onSave: () => Promise<void>;
  onDiscard: () => void;
}

export function SaveBar({ dirtyCount, versionName, onSave, onDiscard }: SaveBarProps) {
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);

  if (dirtyCount === 0 && !lastSaved) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave();
      setLastSaved(`Saved ${dirtyCount} cells to ${versionName}`);
      setTimeout(() => setLastSaved(null), 4000);
    } catch (err) {
      console.error("Save failed:", err);
    } finally {
      setSaving(false);
    }
  };

  if (dirtyCount === 0 && lastSaved) {
    return (
      <div style={{
        position: "fixed", bottom: 20, left: "50%", transform: "translateX(-50%)",
        background: "var(--success)", color: "#fff", padding: "8px 16px",
        borderRadius: 6, fontSize: 12, fontWeight: 500, zIndex: 1000,
        display: "flex", alignItems: "center", gap: 6,
      }}>
        <span>&#10003;</span> {lastSaved}
      </div>
    );
  }

  return (
    <div style={{
      position: "fixed", bottom: 20, left: "50%", transform: "translateX(-50%)",
      background: "var(--bg-card)", border: "1px solid var(--accent)",
      padding: "8px 16px", borderRadius: 8, fontSize: 12, zIndex: 1000,
      display: "flex", alignItems: "center", gap: 12,
      boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
    }}>
      <span style={{ color: "var(--text-secondary)" }}>
        <strong style={{ color: "var(--accent)" }}>{dirtyCount}</strong> unsaved {dirtyCount === 1 ? "cell" : "cells"}
      </span>
      <button
        onClick={handleSave}
        disabled={saving}
        style={{
          background: "var(--accent)", color: "#fff", border: "none",
          borderRadius: 4, padding: "5px 12px", fontSize: 12,
          fontWeight: 600, cursor: saving ? "wait" : "pointer",
          opacity: saving ? 0.7 : 1,
        }}
      >
        {saving ? "Saving..." : `Save to ${versionName}`}
      </button>
      <button
        onClick={onDiscard}
        style={{
          background: "transparent", color: "var(--text-muted)", border: "1px solid var(--bg-card-border)",
          borderRadius: 4, padding: "5px 10px", fontSize: 11, cursor: "pointer",
        }}
      >
        Discard
      </button>
    </div>
  );
}
