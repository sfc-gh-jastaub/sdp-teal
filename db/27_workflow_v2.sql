-- ═══════════════════════════════════════════════════════════════
-- SDP v5.0 W6: Enhanced Workflow — Multi-Step Approval Chains
-- Run as FDF_MERIDIAN.APP.FDF_MERIDIAN_APP service role.
-- ═══════════════════════════════════════════════════════════════

-- ── DIM_APPROVAL_CHAIN: Configurable approval workflows ───────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.DIM_APPROVAL_CHAIN (
    chain_id        VARCHAR(50) NOT NULL,
    chain_name      VARCHAR(200),
    entity_id       VARCHAR(50),
    module_id       VARCHAR(50),
    is_active       BOOLEAN DEFAULT TRUE,
    CONSTRAINT pk_approval_chain PRIMARY KEY (chain_id)
);

-- ── DIM_APPROVAL_STEP: Steps within a chain ───────────────────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.DIM_APPROVAL_STEP (
    step_id             VARCHAR(50) NOT NULL,
    chain_id            VARCHAR(50) NOT NULL,
    step_order          INT NOT NULL,
    step_name           VARCHAR(200),
    approver_type       VARCHAR(20),
    approver_id         VARCHAR(50),
    dynamic_rule        VARCHAR(500),
    required_count      INT DEFAULT 1,
    auto_approve_after_days INT,
    can_reject          BOOLEAN DEFAULT TRUE,
    can_request_revision BOOLEAN DEFAULT TRUE,
    CONSTRAINT pk_approval_step PRIMARY KEY (step_id)
);

-- ── FACT_APPROVAL_INSTANCE: Active approval workflows ─────────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.FACT_APPROVAL_INSTANCE (
    instance_id     VARCHAR(50) NOT NULL,
    chain_id        VARCHAR(50) NOT NULL,
    version_id      VARCHAR(50) NOT NULL,
    entity_id       VARCHAR(50) NOT NULL,
    current_step_id VARCHAR(50),
    status          VARCHAR(20),
    submitted_by    VARCHAR(50),
    submitted_at    TIMESTAMP_NTZ,
    completed_at    TIMESTAMP_NTZ,
    completion_note VARCHAR(1000),
    CONSTRAINT pk_approval_instance PRIMARY KEY (instance_id)
);

ALTER TABLE FDF_MERIDIAN.FACTS.FACT_APPROVAL_INSTANCE
    CLUSTER BY (version_id, entity_id, status);

-- ── FACT_APPROVAL_ACTION: Individual approval/rejection actions ─
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.FACT_APPROVAL_ACTION (
    action_id       VARCHAR(50) NOT NULL,
    instance_id     VARCHAR(50) NOT NULL,
    step_id         VARCHAR(50) NOT NULL,
    actor_id        VARCHAR(50),
    action          VARCHAR(20),
    comment         VARCHAR(2000),
    acted_at        TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    CONSTRAINT pk_approval_action PRIMARY KEY (action_id)
);

-- ═══════════════════════════════════════════════════════════════
-- PROC_RESOLVE_APPROVER: Dynamic approver resolution
-- ═══════════════════════════════════════════════════════════════

CREATE OR REPLACE PROCEDURE FDF_MERIDIAN.FACTS.PROC_RESOLVE_APPROVER(
    p_step_id VARCHAR,
    p_version_id VARCHAR,
    p_entity_id VARCHAR
)
  RETURNS VARIANT
  LANGUAGE JAVASCRIPT
  EXECUTE AS CALLER
AS
$$
  // Load the step
  var stepRow = snowflake.execute({
    sqlText: "SELECT approver_type, approver_id, dynamic_rule FROM FDF_MERIDIAN.FACTS.DIM_APPROVAL_STEP WHERE step_id = ?",
    binds: [P_STEP_ID]
  });
  if (!stepRow.next()) return { error: 'Step not found: ' + P_STEP_ID };

  var approverType = stepRow.getColumnValue(1);
  var approverId = stepRow.getColumnValue(2);
  var dynamicRule = stepRow.getColumnValue(3);
  var resolvedApprover = approverId;

  // Dynamic routing: execute the rule SQL
  if (approverType === 'DYNAMIC' && dynamicRule) {
    try {
      var ruleSQL = dynamicRule.replace(/:version_id/g, "'" + P_VERSION_ID + "'").replace(/:entity_id/g, "'" + P_ENTITY_ID + "'");
      var ruleResult = snowflake.execute({ sqlText: ruleSQL });
      if (ruleResult.next()) {
        resolvedApprover = ruleResult.getColumnValue(1);
      }
    } catch (e) {
      return { error: 'Dynamic rule failed: ' + e.message, fallback: approverId };
    }
  }

  // Check delegation: is the resolved approver OOO?
  var delegateRow = snowflake.execute({
    sqlText: "SELECT delegate_id FROM FDF_MERIDIAN.FACTS.FACT_APPROVAL_DELEGATION WHERE delegator_id = ? AND is_active = TRUE AND start_date <= CURRENT_DATE() AND end_date >= CURRENT_DATE() AND (scope_type = 'ALL' OR (scope_type = 'ENTITY' AND scope_value = ?) OR (scope_type = 'MODULE'))",
    binds: [resolvedApprover, P_ENTITY_ID]
  });
  var delegatedTo = null;
  if (delegateRow.next()) {
    delegatedTo = delegateRow.getColumnValue(1);
  }

  var finalApprover = delegatedTo || resolvedApprover;

  // Audit log
  snowflake.execute({
    sqlText: "INSERT INTO FDF_MERIDIAN.FACTS.SECURITY_AUDIT_LOG (log_id, user_id, action, target_type, target_id, old_value, new_value) VALUES (?, CURRENT_USER(), 'APPROVER_RESOLVED', 'STEP', ?, TO_VARIANT(?), TO_VARIANT(?))",
    binds: ['RES_' + P_STEP_ID + '_' + Date.now(), P_STEP_ID, resolvedApprover, finalApprover]
  });

  return {
    stepId: P_STEP_ID,
    originalApprover: approverId,
    resolvedApprover: resolvedApprover,
    delegatedTo: delegatedTo,
    finalApprover: finalApprover,
    approverType: approverType
  };
$$;


-- ═══════════════════════════════════════════════════════════════
-- PROC_ADVANCE_WORKFLOW: Move to next step or complete
-- ═══════════════════════════════════════════════════════════════

CREATE OR REPLACE PROCEDURE FDF_MERIDIAN.FACTS.PROC_ADVANCE_WORKFLOW(
    p_instance_id VARCHAR,
    p_action VARCHAR,
    p_actor_id VARCHAR,
    p_comment VARCHAR DEFAULT ''
)
  RETURNS VARIANT
  LANGUAGE JAVASCRIPT
  EXECUTE AS CALLER
AS
$$
  // Load instance
  var inst = snowflake.execute({
    sqlText: "SELECT chain_id, current_step_id, version_id, entity_id, status FROM FDF_MERIDIAN.FACTS.FACT_APPROVAL_INSTANCE WHERE instance_id = ?",
    binds: [P_INSTANCE_ID]
  });
  if (!inst.next()) return { error: 'Instance not found' };
  var chainId = inst.getColumnValue(1);
  var currentStepId = inst.getColumnValue(2);
  var versionId = inst.getColumnValue(3);
  var entityId = inst.getColumnValue(4);

  // Record the action
  var actionId = 'ACT_' + P_INSTANCE_ID + '_' + Date.now();
  snowflake.execute({
    sqlText: "INSERT INTO FDF_MERIDIAN.FACTS.FACT_APPROVAL_ACTION (action_id, instance_id, step_id, actor_id, action, comment) VALUES (?, ?, ?, ?, ?, ?)",
    binds: [actionId, P_INSTANCE_ID, currentStepId, P_ACTOR_ID, P_ACTION, P_COMMENT]
  });

  if (P_ACTION === 'REJECT' || P_ACTION === 'REQUEST_REVISION') {
    // Rejection/revision: update instance status, return to submitter
    snowflake.execute({
      sqlText: "UPDATE FDF_MERIDIAN.FACTS.FACT_APPROVAL_INSTANCE SET status = ?, completed_at = CURRENT_TIMESTAMP(), completion_note = ? WHERE instance_id = ?",
      binds: [P_ACTION === 'REJECT' ? 'REJECTED' : 'REVISION_REQUESTED', P_COMMENT, P_INSTANCE_ID]
    });
    return { status: P_ACTION === 'REJECT' ? 'REJECTED' : 'REVISION_REQUESTED', instanceId: P_INSTANCE_ID };
  }

  // Approval: find the next step
  var nextStep = snowflake.execute({
    sqlText: "SELECT step_id FROM FDF_MERIDIAN.FACTS.DIM_APPROVAL_STEP WHERE chain_id = ? AND step_order > (SELECT step_order FROM FDF_MERIDIAN.FACTS.DIM_APPROVAL_STEP WHERE step_id = ?) ORDER BY step_order LIMIT 1",
    binds: [chainId, currentStepId]
  });

  if (nextStep.next()) {
    // Move to next step
    var nextStepId = nextStep.getColumnValue(1);
    snowflake.execute({
      sqlText: "UPDATE FDF_MERIDIAN.FACTS.FACT_APPROVAL_INSTANCE SET current_step_id = ?, status = 'IN_PROGRESS' WHERE instance_id = ?",
      binds: [nextStepId, P_INSTANCE_ID]
    });
    return { status: 'ADVANCED', nextStepId: nextStepId, instanceId: P_INSTANCE_ID };
  } else {
    // No more steps: fully approved
    snowflake.execute({
      sqlText: "UPDATE FDF_MERIDIAN.FACTS.FACT_APPROVAL_INSTANCE SET status = 'APPROVED', completed_at = CURRENT_TIMESTAMP(), completion_note = 'All steps approved' WHERE instance_id = ?",
      binds: [P_INSTANCE_ID]
    });
    return { status: 'APPROVED', instanceId: P_INSTANCE_ID };
  }
$$;
