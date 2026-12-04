-- ═══════════════════════════════════════════════════════════════
-- SDP v5.0 W7: AI Provenance & Audit Enhancement
-- Run as FDF_MERIDIAN.APP.FDF_MERIDIAN_APP service role.
-- ═══════════════════════════════════════════════════════════════

-- ── FACT_AI_AUDIT: Full audit trail for every AI interaction ──
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.FACT_AI_AUDIT (
    audit_id                VARCHAR(50) NOT NULL,
    version_id              VARCHAR(50),
    entity_id               VARCHAR(50),
    module_id               VARCHAR(50),
    account_id              VARCHAR(50),
    period_key              VARCHAR(7),
    dimension_key           VARCHAR(200),

    -- What was suggested
    current_value           NUMBER(18,2),
    suggested_value         NUMBER(18,2),
    suggestion_type         VARCHAR(50),

    -- Confidence
    confidence_score        NUMBER(5,4),
    confidence_band         VARCHAR(10),

    -- Explainability
    rationale_text          VARCHAR(2000),
    feature_importance      VARIANT,
    reference_data          VARIANT,

    -- Model provenance
    model_name              VARCHAR(100),
    model_version           VARCHAR(50),
    model_parameters        VARIANT,
    inference_duration_ms   INT,

    -- User action
    user_action             VARCHAR(20) DEFAULT 'PENDING',
    user_action_by          VARCHAR(100),
    user_action_at          TIMESTAMP_NTZ,
    user_modified_value     NUMBER(18,2),
    user_rejection_reason   VARCHAR(500),

    -- Timestamps
    generated_at            TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    expires_at              TIMESTAMP_NTZ,

    CONSTRAINT pk_ai_audit PRIMARY KEY (audit_id)
);

ALTER TABLE FDF_MERIDIAN.FACTS.FACT_AI_AUDIT
    CLUSTER BY (version_id, module_id, user_action, generated_at);

-- ── Auto-expire pending suggestions older than 30 days ────────
-- Run as a scheduled task:
-- CREATE OR REPLACE TASK FDF_MERIDIAN.FACTS.TSK_EXPIRE_AI_SUGGESTIONS
--     WAREHOUSE = 'SDP_WH'
--     SCHEDULE = '1440 MINUTE'  -- daily
-- AS
--     UPDATE FDF_MERIDIAN.FACTS.FACT_AI_AUDIT
--     SET user_action = 'EXPIRED', user_action_at = CURRENT_TIMESTAMP()
--     WHERE user_action = 'PENDING'
--       AND expires_at IS NOT NULL
--       AND expires_at < CURRENT_TIMESTAMP();
