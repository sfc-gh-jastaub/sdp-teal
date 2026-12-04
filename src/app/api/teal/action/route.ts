// POST /api/teal/action — the presenter's buttons, each one real work in SDP_TEAL.DATA:
//   plan    "Create campaign for selected cohort" → PLAN_CAMPAIGN (the cohort goes into the queue)
//   send    "Approve & Send" (haze)                → SEND_CAMPAIGN
//   approve "Approve" (the agent's flood campaign) → SEND_CAMPAIGN
//   redraft "Redraft" one example message          → REDRAFT_MESSAGE (live AI_COMPLETE)
//   rerun   "Re-run the agent now"                 → RUN_AGENT (a real Cortex Agent run, ~30 s)
//   reset   "Reset demo"                           → RESET_DEMO (keeps the overnight agent work)
import { executeQueryStrict } from "@/lib/snowflake";
import { callResult, insuremeRoute, readJson } from "@/lib/insureme/route";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const BIZ = new Set(["INSURANCE", "AUTOMOTIVE", "ENERGY"]);

interface Body { op?: string; biz?: string; setting?: number; recipientId?: string; persona?: string }

export const POST = insuremeRoute(async (req: Request) => {
  const b = await readJson<Body>(req);
  const biz = String(b.biz ?? "").toUpperCase();
  const needBiz = () => { if (!BIZ.has(biz)) throw new Error(`Unknown business: ${b.biz}`); };
  const call = async (sql: string, binds: (string | number)[]) => callResult(await executeQueryStrict(sql, binds));

  switch (b.op) {
    case "plan": {
      needBiz();
      const setting = Number(b.setting);
      if (![3, 7, 14].includes(setting)) throw new Error(`Unknown setting: ${b.setting}`);
      return call("CALL SDP_TEAL.DATA.PLAN_CAMPAIGN(?, 'HAZE', ?, ?, 'YOU')", [biz, setting, `Chosen by ${b.persona ?? "the area manager"}`]);
    }
    case "send":
      needBiz();
      return call("CALL SDP_TEAL.DATA.SEND_CAMPAIGN(?, 'HAZE')", [biz]);
    case "approve":
      needBiz();
      return call("CALL SDP_TEAL.DATA.SEND_CAMPAIGN(?, 'FLOOD')", [biz]);
    case "redraft": {
      const id = String(b.recipientId ?? "");
      if (!/^[a-z]{3}-[hf]-[1-3]$/.test(id)) throw new Error(`Unknown recipient: ${id}`);
      return call("CALL SDP_TEAL.DATA.REDRAFT_MESSAGE(?)", [id]);
    }
    case "rerun":
      needBiz();
      return call("CALL SDP_TEAL.DATA.RUN_AGENT(?)", [biz]);
    case "reset":
      return call("CALL SDP_TEAL.DATA.RESET_DEMO()", []);
    default:
      throw new Error(`Unknown action: ${b.op}`);
  }
}, "teal-action");
