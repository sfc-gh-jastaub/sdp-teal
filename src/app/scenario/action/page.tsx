"use client";

// Scenario 1, Page 2: Action & Send.
import { PageHeader } from "@/components/page-header";
import { ActionSend } from "@/components/teal/action-send";
import { unitLabel } from "@/lib/teal/model";
import { useTeal } from "@/lib/teal/state";

export default function ScenarioActionPage() {
  const { biz, campaign, sendHaze, ready } = useTeal();
  const setting = campaign.hazeSetting ?? biz.haze.defaultSetting;
  return (
    <div>
      <PageHeader title={`${biz.haze.name} · Action & Send`} subtitle={`${biz.haze.cohortLabel} · ${unitLabel(biz.haze, setting)} of haze`} badge="Investigate" sticky />
      {ready && <ActionSend key={biz.id} biz={biz} scenario={biz.haze} mode="you" setting={setting} onSend={sendHaze} />}
    </div>
  );
}
