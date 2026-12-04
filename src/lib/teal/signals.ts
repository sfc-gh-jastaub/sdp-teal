// Shared signals: one haze forecast drives every Scenario 1, one flash-flood warning every Scenario 2.
// Story date 16 Oct 2026, Singapore. Screens show clock times only.
// PSI actuals are real NEA readings (island-wide 24-hour PSI, SDP_TEAL.DATA.AIR_QUALITY_DAILY);
// the scenario paths are SDP_TEAL.DATA.HAZE_PATH. The constants below are the same values, as fallback.
import { live } from "./live";

export const STORY_DATE = "16 Oct 2026";
export const BRIEF_TIME = "05:40";

const ACTUAL = [118, 127, 152, 149, 135, 133, 146, 144, 168, 188];
// PSI while the haze lasts (17 Oct onwards), and where it settles once it clears.
const PLATEAU = [192, 198, 201, 199, 195, 190, 186, 182, 178, 175, 172, 169, 166, 163];
const CLEAR = 55;
export const UNHEALTHY = 150;

export interface PsiPoint { ds: string; Actual: number | null; Forecast: number | null; Low: number | null; High: number | null; "PSI 150": number }

/** The forecast for one lever choice: PSI high for `days` days from 17 Oct, then it halves its distance to normal air each day. */
export function hazeForecast(days: number): number[] {
  const p = live()?.psiPaths[days];
  if (p && p.length) return p;
  return PLATEAU.map((v, i) => (i < days ? v : Math.round(CLEAR + (PLATEAU[days - 1] - CLEAR) * Math.pow(0.5, i - days + 1))));
}

export function hazeSeries(days: number): PsiPoint[] {
  const actual = live()?.psiActual?.length ? live()!.psiActual : ACTUAL.map((psi, i) => ({ ds: `${7 + i} Oct`, psi }));
  return [
    // The band is zero-width over the actuals (a null would draw a ramp up from zero).
    ...actual.map((a, i) => ({ ds: a.ds, Actual: a.psi, Forecast: i === actual.length - 1 ? a.psi : null, Low: a.psi, High: a.psi, "PSI 150": UNHEALTHY })),
    ...hazeForecast(days).map((v, i) => ({ ds: `${17 + i} Oct`, Actual: null, Forecast: v, Low: Math.round(v * 0.9), High: Math.round(v * 1.1), "PSI 150": UNHEALTHY })),
  ];
}

export const HAZE_HEADLINE = "PSI reached 188 on 16 Oct and is forecast to stay above 150 from 17 Oct, peaking around 200";
export const HAZE_SOURCE = "24-hour PSI · real NEA readings to 16 Oct, scenario 17–30 Oct · shaded band = low to high";

export const FLOOD_WARNING = {
  title: "Heavy rain warning · 14:00–20:00 today",
  detail: "Flash floods possible in low-lying areas. Central case 3 hours of heavy rain, high case 6.",
  hotspots: ["Bukit Timah Road", "Orchard / Stamford Canal", "Tampines Ave 10", "Ang Mo Kio Ave 6", "Jurong Town Hall Rd"],
};
