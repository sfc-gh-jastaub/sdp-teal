"use client";

import { useRef, useEffect, useCallback, useState } from "react";
import { Copy, ClipboardPaste, Lock, Sparkles, MessageSquare, Clock } from "lucide-react";

interface CellContextMenuProps {
  x: number;
  y: number;
  rowId: string;
  rowLabel: string;
  periodKey: string;
  periodLabel: string;
  value: number;
  isAiCell?: boolean;
  isAdmin?: boolean;
  hasComments?: number;
  onClose: () => void;
  onCopy?: () => void;
  onPaste?: () => void;
  onLock?: () => void;
  onViewAiRationale?: () => void;
  onAddComment?: () => void;
  onViewHistory?: () => void;
}

interface MenuItem {
  label: string;
  shortcut: string;
  icon: React.ReactNode;
  action?: () => void;
  visible: boolean;
}

type MenuEntry = MenuItem | "divider";

export default function CellContextMenu({
  x,
  y,
  rowLabel,
  periodLabel,
  value,
  isAiCell = false,
  isAdmin = false,
  hasComments = 0,
  onClose,
  onCopy,
  onPaste,
  onLock,
  onViewAiRationale,
  onAddComment,
  onViewHistory,
}: CellContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [focusIndex, setFocusIndex] = useState(-1);

  const entries: MenuEntry[] = [
    // Group 1
    { label: "Copy Value", shortcut: "Ctrl+C", icon: <Copy size={14} />, action: onCopy, visible: true },
    { label: "Paste Value", shortcut: "Ctrl+V", icon: <ClipboardPaste size={14} />, action: onPaste, visible: true },
    { label: "Lock Cell", shortcut: "Ctrl+L", icon: <Lock size={14} />, action: onLock, visible: isAdmin },
    "divider",
    // Group 2
    { label: "View AI Rationale", shortcut: "Ctrl+/", icon: <Sparkles size={14} />, action: onViewAiRationale, visible: isAiCell },
    "divider",
    // Group 3
    { label: "Add Comment", shortcut: "Ctrl+Shift+C", icon: <MessageSquare size={14} />, action: onAddComment, visible: true },
    {
      label: `View Comments${hasComments ? ` (${hasComments})` : ""}`,
      shortcut: "Ctrl+Shift+C",
      icon: <MessageSquare size={14} />,
      action: onAddComment,
      visible: true,
    },
    { label: "View History", shortcut: "Ctrl+Shift+H", icon: <Clock size={14} />, action: onViewHistory, visible: true },
  ];

  const visibleEntries = entries.filter((e) => e === "divider" || e.visible);

  // Collapse consecutive or leading/trailing dividers
  const cleaned: MenuEntry[] = [];
  for (const entry of visibleEntries) {
    if (entry === "divider") {
      if (cleaned.length > 0 && cleaned[cleaned.length - 1] !== "divider") {
        cleaned.push(entry);
      }
    } else {
      cleaned.push(entry);
    }
  }
  if (cleaned[cleaned.length - 1] === "divider") cleaned.pop();

  const itemIndices = cleaned.reduce<number[]>((acc, entry, i) => {
    if (entry !== "divider") acc.push(i);
    return acc;
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setFocusIndex((prev) => {
          const currentPos = itemIndices.indexOf(prev);
          const next = currentPos < itemIndices.length - 1 ? currentPos + 1 : 0;
          return itemIndices[next];
        });
        return;
      }

      if (e.key === "ArrowUp") {
        e.preventDefault();
        setFocusIndex((prev) => {
          const currentPos = itemIndices.indexOf(prev);
          const next = currentPos > 0 ? currentPos - 1 : itemIndices.length - 1;
          return itemIndices[next];
        });
        return;
      }

      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const entry = cleaned[focusIndex];
        if (entry && entry !== "divider" && entry.action) {
          entry.action();
          onClose();
        }
      }
    },
    [focusIndex, itemIndices, cleaned, onClose]
  );

  // Focus the first item on mount
  useEffect(() => {
    if (itemIndices.length > 0) {
      setFocusIndex(itemIndices[0]);
    }
  }, []);

  // Focus the active menu item when focusIndex changes
  useEffect(() => {
    if (focusIndex >= 0 && menuRef.current) {
      const items = menuRef.current.querySelectorAll<HTMLElement>('[role="menuitem"]');
      const targetIdx = itemIndices.indexOf(focusIndex);
      if (targetIdx >= 0 && items[targetIdx]) {
        items[targetIdx].focus();
      }
    }
  }, [focusIndex, itemIndices]);

  // Click outside to close
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  // Global keyboard shortcut for Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Context menu for ${rowLabel} — ${periodLabel}`}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      style={{
        position: "absolute",
        top: y,
        left: x,
        width: 220,
        background: "var(--bg-card)",
        boxShadow: "var(--shadow-md)",
        borderRadius: "var(--radius-sm)",
        padding: "4px 0",
        zIndex: 9999,
        outline: "none",
      }}
    >
      <div
        style={{
          padding: "6px 12px 4px",
          fontSize: 11,
          color: "var(--text-muted, #888)",
          userSelect: "none",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {rowLabel} · {periodLabel} · {value.toLocaleString()}
      </div>

      {cleaned.map((entry, i) => {
        if (entry === "divider") {
          return (
            <div
              key={`divider-${i}`}
              role="separator"
              style={{
                height: 1,
                margin: "4px 8px",
                background: "var(--border, #e0e0e0)",
              }}
            />
          );
        }

        const isFocused = focusIndex === i;

        return (
          <div
            key={entry.label}
            role="menuitem"
            tabIndex={isFocused ? 0 : -1}
            onClick={() => {
              entry.action?.();
              onClose();
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 12px",
              fontSize: 13,
              cursor: "pointer",
              color: "var(--text-primary, #222)",
              background: isFocused ? "var(--bg-hover, rgba(0,0,0,0.06))" : "transparent",
              outline: "none",
              userSelect: "none",
            }}
            onMouseEnter={() => setFocusIndex(i)}
          >
            <span style={{ display: "flex", flexShrink: 0, color: "var(--text-muted, #888)" }}>
              {entry.icon}
            </span>
            <span style={{ flex: 1 }}>{entry.label}</span>
            <span style={{ fontSize: 11, color: "var(--text-muted, #888)", flexShrink: 0 }}>
              {entry.shortcut}
            </span>
          </div>
        );
      })}
    </div>
  );
}
