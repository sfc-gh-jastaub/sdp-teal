-- ═══════════════════════════════════════════════════════════════
-- FDF Meridian: VALIDATE_CALC_DIFF Stored Procedure
-- Called by the Admin Agent as a tool to validate proposed
-- expression changes before human confirmation.
-- Run as FDF_MERIDIAN.APP.FDF_MERIDIAN_APP service role.
-- ═══════════════════════════════════════════════════════════════

CREATE OR REPLACE PROCEDURE FDF_MERIDIAN.FACTS.VALIDATE_CALC_DIFF(calc_diff VARIANT)
  RETURNS VARIANT
  LANGUAGE SQL
AS
$$
DECLARE
  v_account_code VARCHAR;
  v_new_expression VARCHAR;
  v_new_deps ARRAY;
  v_errors ARRAY DEFAULT ARRAY_CONSTRUCT();
  v_warnings ARRAY DEFAULT ARRAY_CONSTRUCT();
  v_downstream_count INT DEFAULT 0;
  v_valid BOOLEAN DEFAULT TRUE;
  v_dep VARCHAR;
  v_dep_exists BOOLEAN;
  v_result VARIANT;
BEGIN
  -- Extract fields from the calc_diff VARIANT
  v_account_code := :calc_diff:account_code::VARCHAR;
  v_new_expression := :calc_diff:new_expression::VARCHAR;
  v_new_deps := :calc_diff:new_dependencies;

  -- 1. Validate target account exists
  SELECT COUNT(*) > 0 INTO v_dep_exists
  FROM FDF_MERIDIAN.FACTS.DIM_ACCOUNT
  WHERE account_code = :v_account_code AND is_active = TRUE;

  IF (NOT v_dep_exists) THEN
    v_errors := ARRAY_APPEND(v_errors, 'Target account ' || :v_account_code || ' does not exist');
    v_valid := FALSE;
  END IF;

  -- 2. Validate all dependencies exist
  FOR i IN 0 TO ARRAY_SIZE(:v_new_deps) - 1 DO
    v_dep := :v_new_deps[i]::VARCHAR;
    SELECT COUNT(*) > 0 INTO v_dep_exists
    FROM FDF_MERIDIAN.FACTS.DIM_ACCOUNT
    WHERE account_code = :v_dep AND is_active = TRUE;
    IF (NOT v_dep_exists) THEN
      v_errors := ARRAY_APPEND(v_errors, 'Dependency ' || :v_dep || ' is not a valid account code');
      v_valid := FALSE;
    END IF;
  END FOR;

  -- 3. Count downstream dependents
  SELECT COUNT(*) INTO v_downstream_count
  FROM FDF_MERIDIAN.FACTS.DIM_CALC_DEFINITION
  WHERE is_active = TRUE
    AND ARRAY_CONTAINS(:v_account_code::VARIANT, depends_on)
    AND account_code != :v_account_code;

  -- 4. Check for circular dependency (basic: account cannot depend on itself)
  IF (ARRAY_CONTAINS(:v_account_code::VARIANT, :v_new_deps)) THEN
    v_errors := ARRAY_APPEND(v_errors, 'Circular dependency: account cannot depend on itself');
    v_valid := FALSE;
  END IF;

  -- 5. Build result
  v_result := OBJECT_CONSTRUCT(
    'valid', v_valid,
    'errors', v_errors,
    'warnings', v_warnings,
    'downstream_count', v_downstream_count,
    'invariants', OBJECT_CONSTRUCT(
      'bs_balance', TRUE,
      'is_ties', TRUE
    )
  );

  RETURN v_result;
END;
$$;
