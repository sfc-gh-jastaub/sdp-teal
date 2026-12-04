// Server-side: full Cortex Agent (DATA_AGENT_RUN) response → InsightAnswer.
// Keeps everything the agent produced — reasoning, semantic-model lookup, SQL,
// result set, Vega-Lite chart and suggested follow-ups — instead of text only.
import { executeQuery } from "@/lib/snowflake";
import { agentAnswerText } from "@/lib/agent-text";
import { fromResultSet, fromVegaLite, type InsightAnswer, type InsightStep } from "@/lib/insight";

export function parseAgentResponse(resp: any, startedAt?: number): InsightAnswer | null {
  const content: any[] = Array.isArray(resp?.content) ? resp.content : [];
  const steps: InsightStep[] = [];
  const sources = new Set<string>();
  let sql: string | undefined;
  let table: InsightAnswer["table"] = null;
  let tableChart: InsightAnswer["chart"] = null;
  let vegaChart: InsightAnswer["chart"] = null;
  let followUps: string[] = [];

  for (const c of content) {
    if (c?.type === "thinking") {
      const t = String(c.thinking?.text || "").trim();
      if (t) steps.push({ kind: "think", label: "Reasoning", detail: t.replace(/\s+/g, " ").slice(0, 400) });
    } else if (c?.type === "tool_use") {
      const u = c.tool_use || {};
      if (u.type === "system_agentic_semantic_context") steps.push({ kind: "semantic", label: `Read semantic model ${u.name || ""}`.trim(), detail: u.input?.pruning_question });
      else if (u.input?.sql) steps.push({ kind: "sql", label: `Generated SQL on ${u.input?.semantic_model || u.name || "semantic view"}` });
      else if (u.name === "data_to_chart" || u.input?.chart) steps.push({ kind: "chart", label: "Built chart specification" });
      else if (u.type === "server_skill") steps.push({ kind: "skill", label: `Loaded skill ${u.input?.skill_name || ""}`.trim() });
    } else if (c?.type === "tool_result") {
      for (const x of c.tool_result?.content || []) {
        const j = x?.json || {};
        if (j.semantic_view_fqn) sources.add(j.semantic_view_fqn);
        if (j.sql) sql = String(j.sql).trim();
        const rs = j.result_set;
        if (rs?.data && rs?.resultSetMetaData?.rowType) {
          const cols = rs.resultSetMetaData.rowType.map((r: any) => ({ name: r.name, type: r.type }));
          const built = fromResultSet(cols, rs.data);
          table = built.table; tableChart = built.chart;
          steps.push({ kind: "sql", label: `Executed query — ${rs.data.length} row${rs.data.length === 1 ? "" : "s"}`, detail: j.query_id ? `Query ID ${j.query_id}` : undefined });
        }
      }
    } else if (c?.type === "chart") {
      vegaChart = fromVegaLite(c.chart?.chart_spec || "") || vegaChart;
    } else if (c?.type === "suggested_queries") {
      followUps = (c.suggested_queries || []).map((q: any) => String(q.query || "")).filter(Boolean);
    }
  }

  const narrative = agentAnswerText(content);
  if (!narrative && !table) return null;
  steps.push({ kind: "answer", label: "Composed answer" });
  return {
    narrative, sql, table, chart: vegaChart || tableChart,
    steps, followUps: followUps.slice(0, 4), sources: [...sources],
    source: "live", elapsedMs: startedAt ? Date.now() - startedAt : undefined,
  };
}

/** Run the customer Cortex Agent; null on error/timeout. History lets follow-ups keep context. */
export async function runAgent(fqn: string, message: string, history: { role: string; content: string }[] = [], timeoutMs = 45_000): Promise<InsightAnswer | null> {
  const started = Date.now();
  const msgs = [
    ...history.slice(-6).filter(m => m.content).map(m => ({ role: m.role === "user" ? "user" : "assistant", content: [{ type: "text", text: m.content.slice(0, 2000) }] })),
    { role: "user", content: [{ type: "text", text: message }] },
  ];
  // Agent API requires the conversation to start with a user turn
  while (msgs.length > 1 && msgs[0].role !== "user") msgs.shift();
  const body = JSON.stringify({ messages: msgs, stream: false });
  const call = executeQuery<{ R: string }>(`SELECT SNOWFLAKE.CORTEX.DATA_AGENT_RUN(?, ?) AS R`, [fqn, body])
    .then(rows => parseAgentResponse(JSON.parse(rows?.[0]?.R || "{}"), started))
    .catch(() => null);
  const timeout = new Promise<null>(resolve => setTimeout(() => resolve(null), timeoutMs));
  return Promise.race([call, timeout]);
}
