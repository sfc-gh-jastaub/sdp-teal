"use client";
import { useState, useEffect, useCallback, useMemo } from "react";
import { X, RotateCcw, Lock } from "lucide-react";
import { CURRENCY_CODE } from "@/lib/planning-constants";

// ─── INTERFACES ──────────────────────────────────────────────

interface AuditTrailDrawerProps {
  module: string;
  accountCode: string;
  period: string;
  versionId: number;
  currentValue: number;
  onClose: () => void;
  onRestore?: (auditId: string, value: number) => void;
  entries?: AuditEntry[];
}

interface AuditEntry {
  id: string;
  action: "CELL_EDIT" | "AI_ACCEPT" | "AI_REJECT" | "LOCK" | "IMPORT";
  previousValue: number;
  newValue: number;
  delta: number;
  currency: string;
  userName: string;
  timestamp: string;
  sessionId: string;
}

// ─── HELPERS ─────────────────────────────────────────────────

const compactFmt = new Intl.NumberFormat("de-DE", {
  notation: "compact",
  compactDisplay: "short",
  maximumFractionDigits: 1,
});

const CURRENCY_SYMBOLS: Record<string, string> = { EUR: "\u20ac", USD: "$", GBP: "\u00a3", CHF: "CHF " };
function currencySymbol(code: string) { return CURRENCY_SYMBOLS[code] || code + " "; }

function fmtValue(value: number, currency: string): string {
  return `${currencySymbol(currency)}${compactFmt.format(value)}`;
}

function fmtDelta(delta: number, currency: string): string {
  const symbol = currencySymbol(currency);
  const sign = delta >= 0 ? "+" : "";
  return `${sign}${symbol}${compactFmt.format(Math.abs(delta))}`;
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffH = diffMs / 3_600_000;
  if (diffH < 1) return `${Math.round(diffMs / 60_000)}m ago`;
  if (diffH < 24) return `${Math.round(diffH)}h ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function sessionLabel(entries: AuditEntry[]): string {
  const first = entries[entries.length - 1];
  const d = new Date(first.timestamp);
  const now = new Date();
  const diffH = (now.getTime() - d.getTime()) / 3_600_000;
  if (diffH < 24) return `Today — ${first.userName}`;
  if (diffH < 48) return `Yesterday — ${first.userName}`;
  return `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} — ${first.userName}`;
}

// ─── ACTION INDICATOR ────────────────────────────────────────

function ActionDot({ action }: { action: AuditEntry["action"] }) {
  const base: React.CSSProperties = {
    width: 20,
    height: 20,
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 11,
    fontWeight: 600,
    flexShrink: 0,
  };

  switch (action) {
    case "CELL_EDIT":
      return <span style={{ ...base, background: "var(--accent)", color: "#fff" }} />;
    case "AI_ACCEPT":
      return (
        <span style={{ ...base, background: "var(--ai-spark)", color: "#fff" }}>
          ✦
        </span>
      );
    case "AI_REJECT":
      return (
        <span
          style={{
            ...base,
            background: "transparent",
            border: "2px solid var(--error)",
            boxSizing: "border-box",
          }}
        />
      );
    case "LOCK":
      return (
        <span style={{ ...base, background: "var(--text-muted)", color: "#fff", fontSize: 10 }}>
          <Lock size={10} />
        </span>
      );
    case "IMPORT":
      return <span style={{ ...base, background: "var(--text-muted)", color: "#fff", fontSize: 10 }}>↓</span>;
    default:
      return <span style={base} />;
  }
}

const ACTION_LABELS: Record<AuditEntry["action"], string> = {
  CELL_EDIT: "Manual Edit",
  AI_ACCEPT: "AI Suggestion Accepted",
  AI_REJECT: "AI Suggestion Rejected",
  LOCK: "Cell Locked",
  IMPORT: "Data Import",
};

// ─── COMPONENT ───────────────────────────────────────────────

export default function AuditTrailDrawer({
  module,
  accountCode,
  period,
  versionId,
  currentValue,
  onClose,
  onRestore,
}: AuditTrailDrawerProps) {
  const [open, setOpen] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState<AuditEntry | null>(null);
  const [collapsedSessions, setCollapsedSessions] = useState<Set<string>>(new Set());
  const [undoToast, setUndoToast] = useState<{ auditId: string; restoredValue: number; previousValue: number } | null>(null);

  const entries = useMemo<AuditEntry[]>(() => [], []);

  // group by session
  const sessionGroups = useMemo(() => {
    const map = new Map<string, AuditEntry[]>();
    for (const e of entries) {
      const arr = map.get(e.sessionId) || [];
      arr.push(e);
      map.set(e.sessionId, arr);
    }
    return Array.from(map.entries());
  }, [entries]);

  // animate in
  useEffect(() => {
    requestAnimationFrame(() => setOpen(true));
  }, []);

  // close on Escape
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (confirmRestore) {
          setConfirmRestore(null);
        } else {
          handleClose();
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmRestore]);

  function handleClose() {
    setOpen(false);
    setTimeout(onClose, 300);
  }

  function toggleSession(sessionId: string) {
    setCollapsedSessions((prev) => {
      const next = new Set(prev);
      if (next.has(sessionId)) next.delete(sessionId);
      else next.add(sessionId);
      return next;
    });
  }

  function handleRestore(entry: AuditEntry) {
    setConfirmRestore(entry);
  }

  function executeRestore() {
    if (!confirmRestore || !onRestore) return;
    const restoredValue = confirmRestore.newValue;
    const previousValue = currentValue;
    onRestore(confirmRestore.id, restoredValue);
    setUndoToast({ auditId: confirmRestore.id, restoredValue, previousValue });
    setConfirmRestore(null);
    setTimeout(() => setUndoToast(null), 5000);
  }

  return (
    <div style={styles.wrapper}>
      {/* Backdrop */}
      <div
        style={{
          ...styles.backdrop,
          opacity: open ? 1 : 0,
        }}
        onClick={handleClose}
      />

      {/* Drawer */}
      <div
        style={{
          ...styles.drawer,
          transform: open ? "translateX(0)" : "translateX(100%)",
        }}
        role="dialog"
        aria-label="Audit Trail"
      >
        {/* Header */}
        <div style={styles.header}>
          <div>
            <div style={styles.title}>Audit Trail</div>
            <div style={styles.subtitle}>
              {module} · {accountCode} · {period} · v{versionId}
            </div>
          </div>
          <button style={styles.closeBtn} onClick={handleClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {/* Current value */}
        <div style={styles.currentBanner}>
          <span style={styles.currentLabel}>Current Value</span>
          <span style={styles.currentValue}>
            {fmtValue(currentValue, entries[0]?.currency ?? CURRENCY_CODE)}
          </span>
        </div>

        {/* Session Log */}
        <div style={styles.sectionHeader}>Session Log</div>
        <div style={styles.timeline}>
          {sessionGroups.map(([sessionId, group]) => {
            const collapsed = collapsedSessions.has(sessionId);
            return (
              <div key={sessionId} style={styles.sessionGroup}>
                <button
                  style={styles.sessionToggle}
                  onClick={() => toggleSession(sessionId)}
                  aria-expanded={!collapsed}
                >
                  <span style={styles.sessionChevron}>{collapsed ? "▸" : "▾"}</span>
                  <span style={styles.sessionLabel}>{sessionLabel(group)}</span>
                  <span style={styles.sessionCount}>{group.length}</span>
                </button>

                {!collapsed &&
                  group.map((entry, idx) => (
                    <div key={entry.id} style={styles.entryRow}>
                      {/* Timeline connector */}
                      <div style={styles.timelineCol}>
                        <ActionDot action={entry.action} />
                        {idx < group.length - 1 && <div style={styles.connector} />}
                      </div>

                      {/* Content */}
                      <div style={styles.entryContent}>
                        <div style={styles.entryTop}>
                          <span style={styles.actionLabel}>
                            {ACTION_LABELS[entry.action]}
                          </span>
                          <span style={styles.entryTime}>{fmtTime(entry.timestamp)}</span>
                        </div>

                        {entry.action !== "LOCK" && entry.delta !== 0 && (
                          <div style={styles.entryValues}>
                            <span style={styles.valueTransition}>
                              {fmtValue(entry.previousValue, entry.currency)} →{" "}
                              {fmtValue(entry.newValue, entry.currency)}
                            </span>
                            <span
                              style={{
                                ...styles.deltaPill,
                                background:
                                  entry.delta >= 0
                                    ? "color-mix(in srgb, var(--success) 12%, transparent)"
                                    : "color-mix(in srgb, var(--error) 12%, transparent)",
                                color: entry.delta >= 0 ? "var(--success)" : "var(--error)",
                              }}
                            >
                              {fmtDelta(entry.delta, entry.currency)}
                            </span>
                          </div>
                        )}

                        {entry.action === "LOCK" && (
                          <div style={styles.entryValues}>
                            <span style={styles.valueTransition}>
                              Locked at {fmtValue(entry.newValue, entry.currency)}
                            </span>
                          </div>
                        )}

                        <div style={styles.entryUser}>{entry.userName}</div>

                        {/* Restore button — not on current (first) entry or LOCK/IMPORT */}
                        {onRestore &&
                          entry.id !== entries[0]?.id &&
                          entry.action !== "LOCK" &&
                          entry.action !== "IMPORT" && (
                            <button
                              style={styles.restoreBtn}
                              onClick={() => handleRestore(entry)}
                            >
                              <RotateCcw size={12} />
                              Restore
                            </button>
                          )}
                      </div>
                    </div>
                  ))}
              </div>
            );
          })}
        </div>
      </div>

      {/* Restore confirmation dialog */}
      {confirmRestore && (
        <div style={styles.dialogOverlay} onClick={() => setConfirmRestore(null)}>
          <div style={styles.dialog} onClick={(e) => e.stopPropagation()}>
            <div style={styles.dialogTitle}>Restore Value</div>
            <div style={styles.dialogBody}>
              Restore to {fmtValue(confirmRestore.newValue, confirmRestore.currency)}? This
              will overwrite the current value of{" "}
              {fmtValue(currentValue, confirmRestore.currency)}.
            </div>
            <div style={styles.dialogActions}>
              <button style={styles.dialogCancel} onClick={() => setConfirmRestore(null)}>
                Cancel
              </button>
              <button style={styles.dialogConfirm} onClick={executeRestore}>
                Restore
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Undo toast */}
      {undoToast && (
        <div style={styles.toast}>
          <span>
            Restored to{" "}
            {fmtValue(undoToast.restoredValue, entries[0]?.currency ?? CURRENCY_CODE)}
          </span>
          <button
            style={styles.toastUndo}
            onClick={() => {
              onRestore?.(undoToast.auditId, undoToast.previousValue);
              setUndoToast(null);
            }}
          >
            Undo
          </button>
          <button style={styles.toastClose} onClick={() => setUndoToast(null)} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

// ─── STYLES ──────────────────────────────────────────────────

const styles: Record<string, React.CSSProperties> = {
  wrapper: {
    position: "fixed",
    inset: 0,
    zIndex: 1000,
    pointerEvents: "auto",
  },
  backdrop: {
    position: "absolute",
    inset: 0,
    background: "rgba(0,0,0,0.08)",
    transition: "opacity 300ms var(--ease-out)",
  },
  drawer: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    width: 400,
    background: "var(--bg-card)",
    borderLeft: "1px solid var(--bg-card-border)",
    boxShadow: "var(--shadow-xl)",
    display: "flex",
    flexDirection: "column",
    transition: "transform 300ms var(--ease-out)",
    overflow: "hidden",
  },
  header: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    padding: "20px 20px 12px",
    borderBottom: "1px solid var(--bg-card-border)",
  },
  title: {
    fontSize: 16,
    fontWeight: 700,
    color: "var(--text-primary)",
    letterSpacing: "-0.01em",
  },
  subtitle: {
    fontSize: 12,
    color: "var(--text-muted)",
    marginTop: 2,
  },
  closeBtn: {
    background: "none",
    border: "none",
    cursor: "pointer",
    padding: 6,
    borderRadius: "var(--radius-sm)",
    color: "var(--text-muted)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    transition: "background var(--transition-fast)",
  },
  currentBanner: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "12px 20px",
    background: "var(--bg-secondary)",
    borderBottom: "1px solid var(--bg-card-border)",
  },
  currentLabel: {
    fontSize: 12,
    color: "var(--text-muted)",
    fontWeight: 500,
  },
  currentValue: {
    fontSize: 14,
    fontWeight: 700,
    color: "var(--text-primary)",
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: 600,
    color: "var(--text-muted)",
    textTransform: "uppercase" as const,
    letterSpacing: "0.06em",
    padding: "16px 20px 8px",
  },
  timeline: {
    flex: 1,
    overflowY: "auto" as const,
    padding: "0 20px 20px",
  },
  sessionGroup: {
    marginBottom: 4,
  },
  sessionToggle: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    width: "100%",
    background: "none",
    border: "none",
    cursor: "pointer",
    padding: "8px 0",
    textAlign: "left" as const,
  },
  sessionChevron: {
    fontSize: 11,
    color: "var(--text-muted)",
    width: 14,
  },
  sessionLabel: {
    fontSize: 12,
    fontWeight: 600,
    color: "var(--text-secondary)",
    flex: 1,
  },
  sessionCount: {
    fontSize: 11,
    color: "var(--text-muted)",
    background: "var(--bg-secondary)",
    borderRadius: "var(--radius-xs)",
    padding: "1px 6px",
  },
  entryRow: {
    display: "flex",
    gap: 12,
    paddingLeft: 6,
  },
  timelineCol: {
    display: "flex",
    flexDirection: "column" as const,
    alignItems: "center",
    width: 20,
    flexShrink: 0,
  },
  connector: {
    width: 2,
    flex: 1,
    minHeight: 12,
    background: "var(--bg-card-border)",
  },
  entryContent: {
    flex: 1,
    paddingBottom: 16,
    minWidth: 0,
  },
  entryTop: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  actionLabel: {
    fontSize: 13,
    fontWeight: 600,
    color: "var(--text-primary)",
  },
  entryTime: {
    fontSize: 11,
    color: "var(--text-muted)",
    flexShrink: 0,
  },
  entryValues: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
    flexWrap: "wrap" as const,
  },
  valueTransition: {
    fontSize: 12,
    color: "var(--text-secondary)",
  },
  deltaPill: {
    fontSize: 11,
    fontWeight: 600,
    padding: "1px 8px",
    borderRadius: "var(--radius-xs)",
    whiteSpace: "nowrap" as const,
  },
  entryUser: {
    fontSize: 11,
    color: "var(--text-muted)",
    marginTop: 3,
  },
  restoreBtn: {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    marginTop: 6,
    padding: "3px 10px",
    fontSize: 11,
    fontWeight: 500,
    color: "var(--accent)",
    background: "none",
    border: "1px solid var(--bg-card-border)",
    borderRadius: "var(--radius-sm)",
    cursor: "pointer",
    transition: "background var(--transition-fast)",
  },

  // ─── Confirmation dialog ───
  dialogOverlay: {
    position: "fixed" as const,
    inset: 0,
    zIndex: 1010,
    background: "rgba(0,0,0,0.24)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  dialog: {
    background: "var(--bg-card)",
    borderRadius: "var(--radius-md)",
    boxShadow: "var(--shadow-lg)",
    padding: 24,
    width: 360,
    maxWidth: "90vw",
  },
  dialogTitle: {
    fontSize: 15,
    fontWeight: 700,
    color: "var(--text-primary)",
    marginBottom: 8,
  },
  dialogBody: {
    fontSize: 13,
    color: "var(--text-secondary)",
    lineHeight: 1.5,
    marginBottom: 20,
  },
  dialogActions: {
    display: "flex",
    justifyContent: "flex-end",
    gap: 8,
  },
  dialogCancel: {
    padding: "6px 16px",
    fontSize: 13,
    fontWeight: 500,
    color: "var(--text-secondary)",
    background: "var(--bg-secondary)",
    border: "1px solid var(--bg-card-border)",
    borderRadius: "var(--radius-sm)",
    cursor: "pointer",
  },
  dialogConfirm: {
    padding: "6px 16px",
    fontSize: 13,
    fontWeight: 600,
    color: "#fff",
    background: "var(--accent)",
    border: "none",
    borderRadius: "var(--radius-sm)",
    cursor: "pointer",
  },

  // ─── Undo toast ───
  toast: {
    position: "fixed" as const,
    bottom: 24,
    right: 24,
    zIndex: 1020,
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "10px 16px",
    background: "var(--text-primary)",
    color: "#fff",
    fontSize: 13,
    borderRadius: "var(--radius-md)",
    boxShadow: "var(--shadow-lg)",
  },
  toastUndo: {
    background: "none",
    border: "none",
    color: "var(--accent)",
    fontWeight: 600,
    fontSize: 13,
    cursor: "pointer",
    padding: 0,
    textDecoration: "underline",
    filter: "brightness(1.6)",
  },
  toastClose: {
    background: "none",
    border: "none",
    color: "rgba(255,255,255,0.6)",
    cursor: "pointer",
    padding: 0,
    display: "flex",
    alignItems: "center",
  },
};
