import "server-only";

import { executeQuery } from "@/lib/snowflake";

type PrepStateRow = {
  STATUS: string | null;
  PREP_DATE: string | null;
  STARTED_AT: string | null;
};

type TodayRow = { TODAY_SG: string };

export async function kickPrep(reason: string): Promise<{ started: boolean; status: string }> {
  try {
    const [state] = await executeQuery<PrepStateRow>(
      "SELECT STATUS, PREP_DATE, STARTED_AT FROM SDP_INSUREME.OPS.PREP_STATE WHERE ID = 1"
    );

    if (!state) {
      console.log(`[prep] ${reason}: prep state missing`);
      return { started: false, status: "MISSING" };
    }

    const [today] = await executeQuery<TodayRow>(
      "SELECT CONVERT_TIMEZONE('Asia/Singapore', CURRENT_TIMESTAMP())::DATE::STRING AS TODAY_SG"
    );
    const todaySg = today?.TODAY_SG ?? "";

    if (state.STATUS === "READY" && state.PREP_DATE === todaySg) {
      console.log(`[prep] ${reason}: already ready for ${todaySg}`);
      return { started: false, status: "READY" };
    }

    if (state.STATUS === "RUNNING" && state.STARTED_AT) {
      const startedAt = new Date(state.STARTED_AT);
      if (!Number.isNaN(startedAt.getTime()) && Date.now() - startedAt.getTime() < 20 * 60 * 1000) {
        console.log(`[prep] ${reason}: already running`);
        return { started: false, status: "RUNNING" };
      }
    }

    await executeQuery("EXECUTE TASK SDP_INSUREME.OPS.T_PREP");
    console.log(`[prep] ${reason}: started task`);
    return { started: true, status: "QUEUED" };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.log(`[prep] ${reason}: ${message}`);
    return { started: false, status: `ERROR: ${message}` };
  }
}