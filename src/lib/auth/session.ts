// ═══════════════════════════════════════════════════════════════
// v5.0 W2: Session Management
// Loads AuthContext from Snowflake security tables for the
// current user. Called once per request in API middleware.
// ═══════════════════════════════════════════════════════════════

import { executeQuery } from "@/lib/snowflake";
import type { AuthContext, RoleId, PermissionId, AccessLevel } from "./authorization";

export async function loadAuthContext(userId?: string): Promise<AuthContext> {
  const currentUser = userId || "CURRENT_USER";

  // Load user record
  const userRows = await executeQuery<any>(
    currentUser === "CURRENT_USER"
      ? `SELECT user_id, display_name, role_id, is_active FROM SDP_INSUREME.PUBLIC.DIM_USER WHERE user_id = CURRENT_USER()`
      : `SELECT user_id, display_name, role_id, is_active FROM SDP_INSUREME.PUBLIC.DIM_USER WHERE user_id = '${currentUser.replace(/'/g, "''")}'`
  );

  if (!userRows || userRows.length === 0) {
    // Unknown user — return minimal VIEWER context
    return createDefaultContext(currentUser);
  }

  const user = userRows[0];
  if (!user.IS_ACTIVE) {
    return createDefaultContext(user.USER_ID);
  }

  const role = (user.ROLE_ID || "VIEWER") as RoleId;

  // Load permissions for this role
  const permRows = await executeQuery<any>(
    `SELECT permission_id FROM SDP_INSUREME.PUBLIC.FACT_ROLE_PERMISSION WHERE role_id = '${role}'`
  );
  const permissions = new Set<PermissionId>(
    (permRows || []).map((r: any) => r.PERMISSION_ID as PermissionId)
  );

  // Load entity access
  const entityRows = await executeQuery<any>(
    `SELECT entity_id, access_level FROM SDP_INSUREME.PUBLIC.FACT_USER_ENTITY_ACCESS WHERE user_id = '${user.USER_ID.replace(/'/g, "''")}'`
  );
  const entityAccess = new Map<string, "READ" | "WRITE">();
  for (const r of entityRows || []) {
    entityAccess.set(r.ENTITY_ID, r.ACCESS_LEVEL as "READ" | "WRITE");
  }

  // Load dimension access
  const dimRows = await executeQuery<any>(
    `SELECT dimension_key, member_value, access_level FROM SDP_INSUREME.PUBLIC.FACT_USER_DIMENSION_ACCESS WHERE user_id = '${user.USER_ID.replace(/'/g, "''")}'`
  );
  const dimensionAccess = new Map<string, Map<string, AccessLevel>>();
  for (const r of dimRows || []) {
    if (!dimensionAccess.has(r.DIMENSION_KEY)) {
      dimensionAccess.set(r.DIMENSION_KEY, new Map());
    }
    dimensionAccess.get(r.DIMENSION_KEY)!.set(r.MEMBER_VALUE, r.ACCESS_LEVEL as AccessLevel);
  }

  // Load module access
  const modRows = await executeQuery<any>(
    `SELECT module_id, access_level FROM SDP_INSUREME.PUBLIC.FACT_USER_MODULE_ACCESS WHERE user_id = '${user.USER_ID.replace(/'/g, "''")}'`
  );
  const moduleAccess = new Map<string, AccessLevel>();
  for (const r of modRows || []) {
    moduleAccess.set(r.MODULE_ID, r.ACCESS_LEVEL as AccessLevel);
  }

  // Update last login
  await executeQuery<any>(
    `UPDATE SDP_INSUREME.PUBLIC.DIM_USER SET last_login_at = CURRENT_TIMESTAMP() WHERE user_id = '${user.USER_ID.replace(/'/g, "''")}'`
  ).catch(() => {}); // non-critical

  return {
    userId: user.USER_ID,
    displayName: user.DISPLAY_NAME || user.USER_ID,
    role,
    permissions,
    entityAccess,
    dimensionAccess,
    moduleAccess,
  };
}

function createDefaultContext(userId: string): AuthContext {
  return {
    userId,
    displayName: userId,
    role: "VIEWER",
    permissions: new Set(["DATA_READ", "REPORT_VIEW"] as PermissionId[]),
    entityAccess: new Map(),
    dimensionAccess: new Map(),
    moduleAccess: new Map(),
  };
}

export async function loadLockedCells(): Promise<{
  lockedPeriods: Set<string>;
  lockedEntities: Set<string>;
}> {
  const periodRows = await executeQuery<any>(
    `SELECT period_key, version_id FROM SDP_INSUREME.PUBLIC.FACT_PERIOD_LOCK WHERE is_locked = TRUE`
  );
  const lockedPeriods = new Set<string>(
    (periodRows || []).map((r: any) => `${r.PERIOD_KEY}|${r.VERSION_ID}`)
  );

  const entityRows = await executeQuery<any>(
    `SELECT entity_id, version_id FROM SDP_INSUREME.PUBLIC.FACT_ENTITY_LOCK WHERE is_locked = TRUE`
  );
  const lockedEntities = new Set<string>(
    (entityRows || []).map((r: any) => `${r.ENTITY_ID}|${r.VERSION_ID}`)
  );

  return { lockedPeriods, lockedEntities };
}
