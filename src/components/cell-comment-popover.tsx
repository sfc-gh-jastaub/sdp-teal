"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { X } from "lucide-react";

interface CellCommentPopoverProps {
  module: string;
  accountCode: string;
  period: string;
  versionId: number;
  dimPrimary?: string;
  dimSecondary?: string;
  onClose: () => void;
  anchorX: number;
  anchorY: number;
}

interface Comment {
  id: string;
  text: string;
  author: string;
  createdAt: string;
  resolved: boolean;
  resolvedBy?: string;
  parentId?: string;
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function Avatar({ name }: { name: string }) {
  return (
    <div
      style={{
        width: 28,
        height: 28,
        borderRadius: "50%",
        background: "var(--accent)",
        color: "#fff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 11,
        fontWeight: 700,
        flexShrink: 0,
      }}
    >
      {getInitials(name)}
    </div>
  );
}

export function CellCommentIndicator({
  hasUnresolved,
  onClick,
}: {
  hasUnresolved: boolean;
  onClick: (e: React.MouseEvent) => void;
}) {
  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onClick(e);
      }}
      style={{
        position: "absolute",
        top: 2,
        right: 2,
        width: 16,
        height: 16,
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          width: 8,
          height: 8,
          borderRadius: "50%",
          background: hasUnresolved ? "var(--accent)" : "var(--text-muted)",
        }}
      />
    </div>
  );
}

export function CellCommentPopover({
  module,
  accountCode,
  period,
  versionId,
  dimPrimary,
  dimSecondary,
  onClose,
  anchorX,
  anchorY,
}: CellCommentPopoverProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const currentUser = "You";

  const handleClose = useCallback(() => onClose(), [onClose]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") handleClose();
    }
    function onClick(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        handleClose();
      }
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [handleClose]);

  const topLevel = comments.filter((c) => !c.parentId);
  const replies = (parentId: string) => comments.filter((c) => c.parentId === parentId);

  function addComment() {
    const text = draft.trim();
    if (!text) return;
    const comment: Comment = {
      id: crypto.randomUUID(),
      text,
      author: currentUser,
      createdAt: new Date().toISOString(),
      resolved: false,
      parentId: replyTo ?? undefined,
    };
    setComments((prev) => [...prev, comment]);
    setDraft("");
    setReplyTo(null);
  }

  function toggleResolve(id: string) {
    setComments((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, resolved: !c.resolved, resolvedBy: !c.resolved ? currentUser : undefined }
          : c,
      ),
    );
  }

  const cellLabel = [module, accountCode, period, dimPrimary, dimSecondary]
    .filter(Boolean)
    .join(" · ");

  // Position: clamp so popover stays on screen
  const left = Math.min(anchorX, window.innerWidth - 420);
  const top = Math.min(anchorY, window.innerHeight - 520);

  function renderComment(c: Comment, indent: boolean) {
    const threadReplies = indent ? [] : replies(c.id);
    return (
      <div key={c.id} style={{ marginLeft: indent ? 16 : 0 }}>
        <div
          style={{
            display: "flex",
            gap: 8,
            padding: "10px 0",
            borderBottom: "1px solid var(--bg-card-border)",
            opacity: c.resolved ? 0.55 : 1,
          }}
        >
          <Avatar name={c.author} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>
                {c.author}
              </span>
              <span style={{ fontSize: 10, color: "var(--text-muted)" }}>
                {relativeTime(c.createdAt)}
              </span>
            </div>
            <p
              style={{
                margin: 0,
                fontSize: 12,
                lineHeight: 1.5,
                color: "var(--text-secondary)",
                textDecoration: c.resolved ? "line-through" : "none",
              }}
            >
              {c.text}
            </p>
            <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
              {!indent && (
                <button
                  onClick={() => {
                    setReplyTo(c.id);
                    textareaRef.current?.focus();
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    fontSize: 11,
                    color: "var(--accent)",
                    cursor: "pointer",
                    padding: 0,
                  }}
                >
                  Reply
                </button>
              )}
              <button
                onClick={() => toggleResolve(c.id)}
                style={{
                  background: "none",
                  border: "none",
                  fontSize: 11,
                  color: c.resolved ? "var(--success)" : "var(--text-muted)",
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                {c.resolved ? "Resolved" : "Resolve"}
              </button>
            </div>
          </div>
        </div>
        {threadReplies.map((r) => renderComment(r, true))}
      </div>
    );
  }

  return (
    <div
      ref={popoverRef}
      style={{
        position: "fixed",
        left,
        top,
        width: 400,
        maxHeight: 500,
        background: "var(--bg-card)",
        border: "1px solid var(--bg-card-border)",
        borderRadius: "var(--radius-lg)",
        boxShadow: "var(--shadow-lg)",
        zIndex: 80,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "10px 14px",
          borderBottom: "1px solid var(--bg-card-border)",
        }}
      >
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>
            Comments
          </div>
          <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 1 }}>{cellLabel}</div>
        </div>
        <button
          onClick={handleClose}
          style={{
            background: "transparent",
            border: "none",
            color: "var(--text-muted)",
            cursor: "pointer",
            padding: 2,
          }}
        >
          <X size={16} />
        </button>
      </div>

      {/* Comment thread */}
      <div style={{ flex: 1, overflowY: "auto", padding: "4px 14px" }}>
        {topLevel.length === 0 && (
          <div
            style={{
              padding: "24px 0",
              textAlign: "center",
              color: "var(--text-muted)",
              fontSize: 12,
            }}
          >
            No comments yet
          </div>
        )}
        {topLevel.map((c) => renderComment(c, false))}
      </div>

      {/* Compose area */}
      <div
        style={{
          borderTop: "1px solid var(--bg-card-border)",
          padding: "10px 14px",
        }}
      >
        {replyTo && (
          <div
            style={{
              fontSize: 10,
              color: "var(--text-muted)",
              marginBottom: 6,
              display: "flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            <span>
              Replying to{" "}
              {comments.find((c) => c.id === replyTo)?.author ?? "comment"}
            </span>
            <button
              onClick={() => setReplyTo(null)}
              style={{
                background: "none",
                border: "none",
                color: "var(--text-muted)",
                cursor: "pointer",
                padding: 0,
                fontSize: 10,
              }}
            >
              Cancel
            </button>
          </div>
        )}
        <textarea
          ref={textareaRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) addComment();
          }}
          placeholder="Add a comment…"
          rows={2}
          style={{
            width: "100%",
            resize: "none",
            background: "var(--bg-secondary)",
            border: "1px solid var(--bg-card-border)",
            borderRadius: "var(--radius-sm)",
            padding: "8px 10px",
            fontSize: 12,
            color: "var(--text-primary)",
            outline: "none",
            fontFamily: "inherit",
            boxSizing: "border-box",
          }}
        />
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 6 }}>
          <button
            onClick={addComment}
            disabled={!draft.trim()}
            style={{
              background: draft.trim() ? "var(--accent)" : "var(--bg-hover)",
              color: draft.trim() ? "#fff" : "var(--text-muted)",
              border: "none",
              borderRadius: "var(--radius-sm)",
              padding: "6px 14px",
              fontSize: 12,
              fontWeight: 600,
              cursor: draft.trim() ? "pointer" : "default",
            }}
          >
            Submit
          </button>
        </div>
      </div>
    </div>
  );
}
