"use client";
import { createContext, useContext, useState, useCallback, ReactNode } from "react";
import { X } from "lucide-react";

type ToastType = "success" | "error" | "info";

interface Toast {
  id: string;
  message: string;
  type: ToastType;
  duration: number;
  undoAction?: () => void;
}

interface ToastContextValue {
  addToast: (message: string, opts?: { type?: ToastType; duration?: number; undoAction?: () => void }) => void;
}

const ToastContext = createContext<ToastContextValue>({ addToast: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

const MAX_TOASTS = 3;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const addToast = useCallback((message: string, opts?: { type?: ToastType; duration?: number; undoAction?: () => void }) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const type = opts?.type || "info";
    const duration = opts?.duration ?? (type === "error" ? 0 : 3000);
    const toast: Toast = { id, message, type, duration, undoAction: opts?.undoAction };

    setToasts(prev => {
      const next = [...prev, toast];
      if (next.length > MAX_TOASTS) return next.slice(-MAX_TOASTS);
      return next;
    });

    if (duration > 0) {
      setTimeout(() => removeToast(id), duration);
    }
  }, [removeToast]);

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <div className="toast-container" aria-live="polite" role="log">
        {toasts.map(t => (
          <div key={t.id} className={`toast ${t.type}`} role="alert" aria-live={t.type === "error" ? "assertive" : "polite"}>
            <span style={{ flex: 1 }}>{t.message}</span>
            {t.undoAction && (
              <button className="toast-undo" onClick={() => { t.undoAction?.(); removeToast(t.id); }}>
                Undo
              </button>
            )}
            <button className="toast-close" onClick={() => removeToast(t.id)} aria-label="Dismiss">
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
