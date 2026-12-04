// InsureMe demo constants shared by API routes and pages (WI-7 contract: docs/insureme-contract.md).
export const DB = "SDP_INSUREME";
export const OPS = `${DB}.OPS`;

/** Every screen keys off one story date: real NEA readings end here (Central PSI 229). */
export const STORY_DATE = "2026-10-16";
export const STORY_DATE_LABEL = "Friday 16 October 2026";
export const TZ = "Asia/Singapore";

export const CAMPAIGNS = { HAZE: "HAZE", FLOOD: "FLOOD" } as const;
export type CampaignId = keyof typeof CAMPAIGNS;

/** Scenario control values: haze = days PM2.5 stays above 150; flood = hours of heavy rain. */
export const SETTINGS: Record<CampaignId, number[]> = { HAZE: [3, 7, 14], FLOOD: [1, 3, 6] };
export const DEFAULT_SETTING: Record<CampaignId, number> = { HAZE: 7, FLOOD: 3 };

export type PlanLevel = "LOW" | "CENTRAL" | "HIGH";

export const AGENTS = {
  CAMPAIGN: `${OPS}.INSUREME_CAMPAIGN_AGENT`,
  ADVISOR: `${OPS}.INSUREME_ADVISOR`,
} as const;
