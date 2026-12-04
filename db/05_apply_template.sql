-- ═══════════════════════════════════════════════════════════════
-- FDF Meridian: Apply Calc Change Template
-- Executed by the app service role AFTER human confirmation.
-- Placeholders: ${CALC_ID}, ${ACCOUNT_CODE}, ${NEW_EXPRESSION},
--   ${NEW_DEPS_JSON}, ${NEW_VERSION}, ${RATIONALE}, ${NL_PROMPT},
--   ${BEFORE_EXPRESSION}, ${BEFORE_VERSION}, ${CHANGE_ID}
-- ═══════════════════════════════════════════════════════════════

-- 1. Update DIM_CALC_DEFINITION
UPDATE FDF_MERIDIAN.FACTS.DIM_CALC_DEFINITION
SET expression = '${NEW_EXPRESSION}',
    depends_on = PARSE_JSON('${NEW_DEPS_JSON}'),
    calc_version = ${NEW_VERSION},
    rationale = '${RATIONALE}',
    updated_by = CURRENT_USER(),
    updated_at = CURRENT_TIMESTAMP()
WHERE calc_id = '${CALC_ID}';

-- 2. Insert audit log entry
INSERT INTO FDF_MERIDIAN.FACTS.CALC_CHANGE_LOG
  (change_id, calc_id, account_code, nl_prompt, before_expression, after_expression, before_version, after_version, applied_by, applied_at)
VALUES
  ('${CHANGE_ID}', '${CALC_ID}', '${ACCOUNT_CODE}', '${NL_PROMPT}', '${BEFORE_EXPRESSION}', '${NEW_EXPRESSION}', ${BEFORE_VERSION}, ${NEW_VERSION}, CURRENT_USER(), CURRENT_TIMESTAMP());

-- 3. (Optional) CREATE OR ALTER Dynamic Table if this calc maps to one.
-- Uncomment and customize when DT layer is wired:
-- CREATE OR ALTER DYNAMIC TABLE FDF_MERIDIAN.FACTS.DT_${ACCOUNT_CODE}
--   TARGET_LAG = '1 hour'
--   WAREHOUSE = COMPUTE_WH
--   AS
--   SELECT ... -- generated from the new expression
-- ;
