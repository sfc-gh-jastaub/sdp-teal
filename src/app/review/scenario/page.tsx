"use client";

// Agent Review → Scenario and Plan, read-only: the same screen as Scenario 1, filled in by the agent.
import { PageHeader } from "@/components/page-header";
import { ScenarioPlan } from "@/components/teal/scenario-plan";
import { useTeal } from "@/lib/teal/state";

export default function ReviewScenarioPage() {
  const { biz, ready } = useTeal();
  return (
    <div>
      <PageHeader title={`${biz.flood.name} · Scenario & Plan`} subtitle="Filled in by the campaign agent · read-only" badge="Agentic" sticky />
      {ready && <ScenarioPlan key={biz.id} biz={biz} scenario={biz.flood} mode="agent" />}
    </div>
  );
}
