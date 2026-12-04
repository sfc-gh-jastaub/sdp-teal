-- ═══════════════════════════════════════════════════════════════
-- SDP v5.0 W2: Security Model — Row-Level Security Policies
-- Run as FDF_MERIDIAN.APP.FDF_MERIDIAN_APP service role.
--
-- These policies enforce entity-level row access on all fact tables.
-- Users see only data for entities they're assigned to in
-- FACT_USER_ENTITY_ACCESS. ADMIN and AUDITOR roles bypass RLS.
-- ═══════════════════════════════════════════════════════════════

-- ── Entity-level RLS policy ───────────────────────────────────
-- Applied to any column containing an entity identifier.
-- Returns TRUE if:
--   1. User has an entry in FACT_USER_ENTITY_ACCESS for this entity, OR
--   2. User has ADMIN or AUDITOR role (full visibility)
CREATE OR REPLACE ROW ACCESS POLICY FDF_MERIDIAN.FACTS.plan_entry_entity_rls
AS (entry_entity_id VARCHAR) RETURNS BOOLEAN ->
    EXISTS (
        SELECT 1 FROM FDF_MERIDIAN.FACTS.FACT_USER_ENTITY_ACCESS uea
        WHERE uea.user_id = CURRENT_USER()
          AND uea.entity_id = entry_entity_id
    )
    OR EXISTS (
        SELECT 1 FROM FDF_MERIDIAN.FACTS.DIM_USER u
        WHERE u.user_id = CURRENT_USER()
          AND u.role_id IN ('ADMIN', 'AUDITOR')
          AND u.is_active = TRUE
    );

-- ── Apply RLS to core planning fact tables ────────────────────
-- NOTE: These ALTER statements should only run AFTER the tables exist.
-- In deployment, run 22_security_tables.sql first, then this file.

-- FACT_PLAN_ENTRY: core planning data
ALTER TABLE FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY
    ADD ROW ACCESS POLICY FDF_MERIDIAN.FACTS.plan_entry_entity_rls ON (entity_id);

-- FACT_OVERRIDE: manual overrides
ALTER TABLE FDF_MERIDIAN.FACTS.FACT_OVERRIDE
    ADD ROW ACCESS POLICY FDF_MERIDIAN.FACTS.plan_entry_entity_rls ON (entity_id);

-- ── Apply RLS to W1 currency tables ──────────────────────────
-- FACT_CTA_ENTRY: currency translation adjustments
ALTER TABLE FDF_MERIDIAN.FACTS.FACT_CTA_ENTRY
    ADD ROW ACCESS POLICY FDF_MERIDIAN.FACTS.plan_entry_entity_rls ON (entity_id);

-- FACT_REVALUATION_ENTRY: FX revaluation entries
ALTER TABLE FDF_MERIDIAN.FACTS.FACT_REVALUATION_ENTRY
    ADD ROW ACCESS POLICY FDF_MERIDIAN.FACTS.plan_entry_entity_rls ON (entity_id);

-- ── Period-lock enforcement view ──────────────────────────────
-- Utility view: returns locked periods+versions for easy middleware checks.
CREATE OR REPLACE VIEW FDF_MERIDIAN.FACTS.V_LOCKED_CELLS AS
SELECT
    pl.period_key,
    pl.version_id,
    'PERIOD' AS lock_type,
    pl.lock_reason,
    pl.locked_by,
    pl.locked_at
FROM FDF_MERIDIAN.FACTS.FACT_PERIOD_LOCK pl
WHERE pl.is_locked = TRUE

UNION ALL

SELECT
    NULL AS period_key,
    el.version_id,
    'ENTITY:' || el.entity_id AS lock_type,
    el.lock_reason,
    el.locked_by,
    el.locked_at
FROM FDF_MERIDIAN.FACTS.FACT_ENTITY_LOCK el
WHERE el.is_locked = TRUE;
