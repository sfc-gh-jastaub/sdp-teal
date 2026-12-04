// Guards for query-string values that are interpolated into SQL text.
// Numeric/period params must match a strict shape (else treated as absent so
// route defaults apply); free-text params are escaped for Snowflake literals.

const NUMERIC = new Set(["versionId", "version_id", "n", "limit", "compareVersionId", "baseVersionId"]);
// Params used as column identifiers (not literals) must be one of these exact names
const IDENTIFIER = new Set(["group_by"]);
const DIM_COLUMNS = new Set(["dim_primary", "dim_secondary", "dim_tertiary", "dim_quaternary"]);
const PERIOD = new Set(["period", "comparePeriod", "startPeriod", "endPeriod"]);

export function sqlLiteral(v: string): string {
  return v.replace(/\\/g, "\\\\").replace(/'/g, "''");
}

export function safeParam(name: string, raw: string | null): string | null {
  if (raw === null) return null;
  if (NUMERIC.has(name)) return /^\d{1,9}$/.test(raw) ? raw : null;
  if (PERIOD.has(name)) return /^\d{4}(-\d{2})?$/.test(raw) ? raw : null;
  if (IDENTIFIER.has(name)) return DIM_COLUMNS.has(raw) ? raw : null;
  if (raw.length > 200) return null;
  return sqlLiteral(raw);
}

export function safeParams(sp: URLSearchParams) {
  return { get: (name: string) => safeParam(name, sp.get(name)) };
}
