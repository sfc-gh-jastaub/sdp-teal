"use client";

// Scenario 1, Page 1: Scenario & Plan (the manual Investigate path).
import { PageHeader } from "@/components/page-header";
import { ScenarioPlan } from "@/components/teal/scenario-plan";
import { useTeal } from "@/lib/teal/state";

export default function ScenarioPage() {
  const { biz, campaign, planHaze, ready } = useTeal();
  return (
    <div>
      <PageHeader title={`${biz.haze.name} · Scenario & Plan`} subtitle={`${biz.haze.trigger} · you run each step`} badge="Investigate" sticky />
      {ready && <ScenarioPlan key={biz.id} biz={biz} scenario={biz.haze} mode="you" initialSetting={campaign.hazeSetting} onCreate={planHaze} />}
    </div>
  );
}
