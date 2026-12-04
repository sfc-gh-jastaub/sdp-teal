"use client";

// Agent Review → Next best action and Message, read-only: the same screen as Scenario 1, Page 2.
import { PageHeader } from "@/components/page-header";
import { ActionSend } from "@/components/teal/action-send";
import { useTeal } from "@/lib/teal/state";

export default function ReviewActionPage() {
  const { biz, ready } = useTeal();
  return (
    <div>
      <PageHeader title={`${biz.flood.name} · Action & Message`} subtitle="Filled in by the campaign agent · read-only" badge="Agentic" sticky />
      {ready && <ActionSend key={biz.id} biz={biz} scenario={biz.flood} mode="agent" setting={biz.flood.agent!.setting} />}
    </div>
  );
}
