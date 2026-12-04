"use client";
import { useState } from "react";
import { CheckCircle2, XCircle, Loader2, RotateCcw, Database, FileText, BarChart3, Calculator } from "lucide-react";

type StepStatus = "pending" | "running" | "success" | "error";

interface WizardStep {
  id: string;
  label: string;
  description: string;
  icon: React.ReactNode;
  endpoint: string;
  method: "GET" | "POST";
}

const STEPS: WizardStep[] = [
  { id: "db", label: "Database Connection", description: "Verify Snowflake connectivity", icon: <Database size={16} />, endpoint: "/api/health", method: "GET" },
  { id: "schema", label: "Schema Validation", description: "Check formula definitions and account mappings", icon: <FileText size={16} />, endpoint: "/api/coa/formulas", method: "GET" },
  { id: "data", label: "Data Check", description: "Verify planning data exists in cube", icon: <BarChart3 size={16} />, endpoint: "/api/cube/kpis", method: "GET" },
  { id: "calc", label: "Recalculation", description: "Trigger server-side formula recalculation", icon: <Calculator size={16} />, endpoint: "/api/calc/trigger", method: "POST" },
];

export default function DataActivationWizard({ onClose }: { onClose: () => void }) {
  const [stepStatus, setStepStatus] = useState<Record<string, StepStatus>>({});
  const [stepError, setStepError] = useState<Record<string, string>>({});
  const [running, setRunning] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);

  async function runStep(step: WizardStep): Promise<boolean> {
    setStepStatus(prev => ({ ...prev, [step.id]: "running" }));
    try {
      const res = await fetch(step.endpoint, {
        method: step.method,
        ...(step.method === "POST" ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) } : {}),
      });
      const json = await res.json();
      if (res.ok && (json.status === "ok" || json.data)) {
        setStepStatus(prev => ({ ...prev, [step.id]: "success" }));
        return true;
      }
      throw new Error(json?.error?.message || json?.message || `HTTP ${res.status}`);
    } catch (e: any) {
      setStepStatus(prev => ({ ...prev, [step.id]: "error" }));
      setStepError(prev => ({ ...prev, [step.id]: e.message || "Unknown error" }));
      return false;
    }
  }

  async function runAll() {
    setRunning(true);
    setStepStatus({});
    setStepError({});
    for (let i = 0; i < STEPS.length; i++) {
      setCurrentStep(i);
      const ok = await runStep(STEPS[i]);
      if (!ok) { setRunning(false); return; }
    }
    setCurrentStep(STEPS.length);
    setRunning(false);
  }

  async function retryStep(idx: number) {
    setRunning(true);
    setCurrentStep(idx);
    const ok = await runStep(STEPS[idx]);
    if (ok) {
      for (let i = idx + 1; i < STEPS.length; i++) {
        setCurrentStep(i);
        const stepOk = await runStep(STEPS[i]);
        if (!stepOk) { setRunning(false); return; }
      }
      setCurrentStep(STEPS.length);
    }
    setRunning(false);
  }

  const allDone = currentStep === STEPS.length && !running;

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div onClick={onClose} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)" }} />
      <div style={{ position: "relative", width: 480, background: "var(--bg-card)", border: "1px solid var(--bg-card-border)", borderRadius: 12, padding: 24, boxShadow: "var(--shadow-lg)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Data Activation Wizard</h3>
          <button onClick={onClose} style={{ border: "none", background: "transparent", cursor: "pointer", color: "var(--text-muted)", fontSize: 18 }}>×</button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {STEPS.map((step, i) => {
            const status = stepStatus[step.id] || "pending";
            return (
              <div key={step.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: 12, borderRadius: 8, border: "1px solid var(--bg-card-border)", background: status === "success" ? "rgba(16,185,129,0.05)" : status === "error" ? "rgba(239,68,68,0.05)" : "transparent" }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", background: status === "success" ? "rgba(16,185,129,0.15)" : status === "error" ? "rgba(239,68,68,0.15)" : status === "running" ? "rgba(59,130,246,0.15)" : "var(--bg-secondary)", color: status === "success" ? "var(--success)" : status === "error" ? "var(--error)" : status === "running" ? "var(--accent)" : "var(--text-muted)" }}>
                  {status === "running" ? <Loader2 size={16} className="animate-spin" /> : status === "success" ? <CheckCircle2 size={16} /> : status === "error" ? <XCircle size={16} /> : step.icon}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>Step {i + 1}: {step.label}</div>
                  <div style={{ fontSize: 10, color: "var(--text-muted)" }}>{step.description}</div>
                  {status === "error" && stepError[step.id] && (
                    <div style={{ fontSize: 10, color: "var(--error)", marginTop: 4 }}>{stepError[step.id]}</div>
                  )}
                </div>
                {status === "error" && !running && (
                  <button onClick={() => retryStep(i)} style={{ border: "1px solid var(--bg-card-border)", background: "var(--bg-card)", borderRadius: 4, padding: "4px 8px", fontSize: 10, cursor: "pointer", display: "flex", alignItems: "center", gap: 4, color: "var(--text-primary)" }}>
                    <RotateCcw size={10} /> Retry
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 20 }}>
          {!running && !allDone && (
            <button onClick={runAll} className="btn-primary" style={{ padding: "8px 20px", fontSize: 12, borderRadius: 6 }}>
              {Object.values(stepStatus).some(s => s === "error") ? "Retry All" : "Start Activation"}
            </button>
          )}
          {allDone && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 600, color: "var(--success)" }}>
              <CheckCircle2 size={16} /> All steps completed successfully
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
