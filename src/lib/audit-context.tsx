"use client";
import { createContext, useContext, useState, useCallback, useEffect, ReactNode } from "react";
import type { AuditEntry } from "@/components/time-planning-grid";

const STORAGE_KEY = "fdf_audit_entries";

function loadFromStorage(): AuditEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function saveToStorage(entries: AuditEntry[]) {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); } catch {}
}

interface AuditContextType {
  entries: AuditEntry[];
  addEntry: (entry: AuditEntry) => void;
  addEntries: (entries: AuditEntry[]) => void;
  clearEntries: () => void;
}

const AuditContext = createContext<AuditContextType>({ entries: [], addEntry: () => {}, addEntries: () => {}, clearEntries: () => {} });

export function AuditProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<AuditEntry[]>([]);

  // Load from localStorage on mount
  useEffect(() => { setEntries(loadFromStorage()); }, []);

  // Persist to localStorage on every change
  useEffect(() => { if (entries.length > 0) saveToStorage(entries); }, [entries]);

  const addEntry = useCallback((entry: AuditEntry) => setEntries(prev => { const next = [entry, ...prev]; saveToStorage(next); return next; }), []);
  const addEntries = useCallback((newEntries: AuditEntry[]) => setEntries(prev => { const next = [...newEntries, ...prev]; saveToStorage(next); return next; }), []);
  const clearEntries = useCallback(() => { setEntries([]); localStorage.removeItem(STORAGE_KEY); }, []);

  return <AuditContext.Provider value={{ entries, addEntry, addEntries, clearEntries }}>{children}</AuditContext.Provider>;
}

export function useAudit() { return useContext(AuditContext); }
