import { evaluateAllWithLineage, FormulaRow } from "./calc-engine";
import { apiFetch } from "./api-fetch";
import { logEdit } from "./log-edit";

export async function handleCellChangeWithAudit(opts: {
  rowId: string;
  periodKey: string;
  newValue: number;
  previousValue: number;
  module: string;
  version: string;
  versionId: number;
  entity?: string;
  bu?: string;
  formulas: FormulaRow[];
  currentValues: Map<string, number>;
  lagValues?: Map<string, number>;
}): Promise<{ updatedValues: Map<string, number>; lineage: any[] }> {
  logEdit({
    module: opts.module,
    accountCode: opts.rowId,
    period: opts.periodKey,
    versionId: opts.versionId,
    previousValue: opts.previousValue,
    newValue: opts.newValue,
    source: "MANUAL",
  });

  const inputs = new Map(opts.currentValues);
  inputs.set(opts.rowId, opts.newValue);

  const { values, lineage } = evaluateAllWithLineage(
    opts.formulas, inputs, opts.lagValues, opts.rowId
  );

  apiFetch("/api/audit/record", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      lineage: lineage.map(l => ({ ...l, period: opts.periodKey })),
      version: opts.version,
      entity: opts.entity,
      bu: opts.bu,
      module: opts.module,
    }),
  }).catch(err => console.warn("[AUDIT] Lineage write failed:", err));

  return { updatedValues: values, lineage };
}
