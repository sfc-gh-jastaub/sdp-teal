"use client";
import { Component, ErrorInfo, ReactNode, Suspense } from "react";
import { AppProvider } from "@/lib/context";
import { PlanningProvider } from "@/lib/planning-context";
import { BrandProvider } from "@/lib/brand-context";
import { AuditProvider } from "@/lib/audit-context";
import { ToastProvider } from "@/components/toast-provider";
import { AppShell } from "@/components/app-shell";
import { TealProvider } from "@/lib/teal/state";
import "@/lib/static-api";
import "@/lib/lineage-client"; // must load after static-api: wraps the shim's fetch

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error("SDP Error:", error, info); }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 40, textAlign: "center", color: "#94a3b8" }}>
          <h2 style={{ color: "#f87171", marginBottom: 12 }}>Something went wrong</h2>
          <p style={{ fontSize: 13, marginBottom: 16 }}>{this.state.error.message}</p>
          <button onClick={() => { localStorage.clear(); window.location.reload(); }} style={{ padding: "8px 20px", background: "#29B5E8", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", marginRight: 8 }}>Clear cache & reload</button>
          <button onClick={() => this.setState({ error: null })} style={{ padding: "8px 20px", background: "#334155", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>Try again</button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function ClientProviders({ children }: { children: React.ReactNode }) {
  return (
    <ErrorBoundary>
      <AppProvider>
        <TealProvider>
        <PlanningProvider>
          <BrandProvider>
            <AuditProvider>
              <ToastProvider>
                <Suspense><AppShell>{children}</AppShell></Suspense>
              </ToastProvider>
            </AuditProvider>
          </BrandProvider>
        </PlanningProvider>
        </TealProvider>
      </AppProvider>
    </ErrorBoundary>
  );
}
