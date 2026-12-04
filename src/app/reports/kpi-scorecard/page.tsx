import { redirect } from "next/navigation";

// The InsureMe KPI Scorecard reads OPS (the cockpit's data) at /scorecard, outside the reports
// layout, which would load the template planning cube on every page.
export default function KpiScorecardRedirect() {
  redirect("/scorecard");
}
