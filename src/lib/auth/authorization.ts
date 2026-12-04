// ═══════════════════════════════════════════════════════════════
// v5.0 W2: Authorization Layer
// Cell-level, entity-level, module-level, and period-level
// authorization checks for all API endpoints.
// ═══════════════════════════════════════════════════════════════

export type RoleId = "ADMIN" | "PLANNER" | "APPROVER" | "VIEWER" | "AUDITOR";

export type PermissionId =
  | "DATA_READ" | "DATA_WRITE" | "DATA_IMPORT" | "DATA_EXPORT"
  | "WORKFLOW_SUBMIT" | "WORKFLOW_APPROVE" | "WORKFLOW_UNLOCK" | "WORKFLOW_DELEGATE"
  | "ADMIN_USERS" | "ADMIN_SECURITY" | "ADMIN_CONFIG" | "ADMIN_PERIOD_LOCK"
  | "REPORT_VIEW" | "REPORT_SNAPSHOT"
  | "AI_VIEW" | "AI_ACCEPT" | "AI_CONFIGURE";

export type AccessLevel = "READ" | "WRITE" | "HIDDEN";

export interface AuthContext {
  userId: string;
  displayName: string;
  role: RoleId;
  permissions: Set<PermissionId>;
  entityAccess: Map<string, "READ" | "WRITE">;
  dimensionAccess: Map<string, Map<string, AccessLevel>>;
  moduleAccess: Map<string, AccessLevel>;
}

export class ForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ForbiddenError";
  }
}

export function requirePermission(ctx: AuthContext, permission: PermissionId): void {
  if (!ctx.permissions.has(permission)) {
    throw new ForbiddenError(`Missing permission: ${permission}`);
  }
}

export function requireAnyPermission(ctx: AuthContext, permissions: PermissionId[]): void {
  if (!permissions.some((p) => ctx.permissions.has(p))) {
    throw new ForbiddenError(`Missing any of: ${permissions.join(", ")}`);
  }
}

export function hasPermission(ctx: AuthContext, permission: PermissionId): boolean {
  return ctx.permissions.has(permission);
}

export interface CellWriteCheck {
  allowed: boolean;
  reason?: string;
}

export function canWriteCell(
  ctx: AuthContext,
  entityId: string,
  periodKey: string,
  versionId: string,
  moduleId: string,
  lockedPeriods: Set<string>,
  lockedEntities: Set<string>
): CellWriteCheck {
  if (!ctx.permissions.has("DATA_WRITE")) {
    return { allowed: false, reason: "Role lacks write permission" };
  }
  if (ctx.entityAccess.get(entityId) !== "WRITE") {
    return { allowed: false, reason: `No write access to entity "${entityId}"` };
  }
  const modAccess = ctx.moduleAccess.get(moduleId);
  if (modAccess !== "WRITE" && modAccess !== undefined) {
    return { allowed: false, reason: `No write access to module "${moduleId}"` };
  }

  // Period lock: key is "periodKey|versionId"
  const periodLockKey = `${periodKey}|${versionId}`;
  if (lockedPeriods.has(periodLockKey)) {
    return { allowed: false, reason: `Period ${periodKey} is locked for version ${versionId}` };
  }

  // Entity lock: key is "entityId|versionId"
  const entityLockKey = `${entityId}|${versionId}`;
  if (lockedEntities.has(entityLockKey)) {
    return { allowed: false, reason: `Entity "${entityId}" is locked for version ${versionId}` };
  }

  return { allowed: true };
}

export function canReadEntity(ctx: AuthContext, entityId: string): boolean {
  if (ctx.role === "ADMIN" || ctx.role === "AUDITOR") return true;
  const access = ctx.entityAccess.get(entityId);
  return access === "READ" || access === "WRITE";
}

export function canWriteEntity(ctx: AuthContext, entityId: string): boolean {
  if (ctx.role === "ADMIN") return true;
  return ctx.entityAccess.get(entityId) === "WRITE";
}

export function getVisibleEntities(ctx: AuthContext, allEntities: string[]): string[] {
  if (ctx.role === "ADMIN" || ctx.role === "AUDITOR") return allEntities;
  return allEntities.filter((e) => canReadEntity(ctx, e));
}

export function getVisibleDimensionMembers(
  ctx: AuthContext,
  dimensionKey: string,
  allMembers: string[]
): string[] {
  const dimAccess = ctx.dimensionAccess.get(dimensionKey);
  if (!dimAccess) return allMembers; // no restrictions = full access
  return allMembers.filter((m) => {
    const level = dimAccess.get(m);
    return level !== "HIDDEN";
  });
}

export function isAdmin(ctx: AuthContext): boolean {
  return ctx.role === "ADMIN";
}

export function isAuditor(ctx: AuthContext): boolean {
  return ctx.role === "AUDITOR";
}

// Default permission sets per role (for config-time validation)
export const DEFAULT_ROLE_PERMISSIONS: Record<RoleId, PermissionId[]> = {
  ADMIN: [
    "DATA_READ", "DATA_WRITE", "DATA_IMPORT", "DATA_EXPORT",
    "WORKFLOW_SUBMIT", "WORKFLOW_APPROVE", "WORKFLOW_UNLOCK", "WORKFLOW_DELEGATE",
    "ADMIN_USERS", "ADMIN_SECURITY", "ADMIN_CONFIG", "ADMIN_PERIOD_LOCK",
    "REPORT_VIEW", "REPORT_SNAPSHOT",
    "AI_VIEW", "AI_ACCEPT", "AI_CONFIGURE",
  ],
  PLANNER: [
    "DATA_READ", "DATA_WRITE", "DATA_EXPORT",
    "WORKFLOW_SUBMIT", "REPORT_VIEW", "AI_VIEW", "AI_ACCEPT",
  ],
  APPROVER: [
    "DATA_READ", "DATA_EXPORT",
    "WORKFLOW_APPROVE", "WORKFLOW_UNLOCK", "WORKFLOW_DELEGATE",
    "REPORT_VIEW", "REPORT_SNAPSHOT", "AI_VIEW",
  ],
  VIEWER: ["DATA_READ", "DATA_EXPORT", "REPORT_VIEW"],
  AUDITOR: ["DATA_READ", "DATA_EXPORT", "REPORT_VIEW", "REPORT_SNAPSHOT", "AI_VIEW"],
};
