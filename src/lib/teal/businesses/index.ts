import type { BizId, Business } from "../types";
import { INSURANCE } from "./insurance";
import { AUTOMOTIVE } from "./automotive";
import { ENERGY } from "./energy";

export const BUSINESSES: Record<BizId, Business> = { insurance: INSURANCE, automotive: AUTOMOTIVE, energy: ENERGY };
export const BUSINESS_ORDER: BizId[] = ["insurance", "automotive", "energy"];

// Each scenario knows its business, so model.ts can find its figures in the live Snowflake data.
for (const id of BUSINESS_ORDER) {
  BUSINESSES[id].haze.biz = id;
  BUSINESSES[id].flood.biz = id;
}
