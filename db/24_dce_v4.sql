-- ═══════════════════════════════════════════════════════════════
-- SDP v5.0 W3: Scale Enhancement — DCE v4 Engine
-- Run as FDF_MERIDIAN.APP.FDF_MERIDIAN_APP service role.
-- ═══════════════════════════════════════════════════════════════

-- ── Schema additions for incremental recalc ───────────────────
ALTER TABLE FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY ADD COLUMN IF NOT EXISTS is_dirty BOOLEAN DEFAULT FALSE;
ALTER TABLE FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY ADD COLUMN IF NOT EXISTS last_calc_at TIMESTAMP_NTZ;
ALTER TABLE FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY ADD COLUMN IF NOT EXISTS calc_batch_id VARCHAR(50);

-- ── Variance decomposition results table ──────────────────────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.FACT_VARIANCE_DECOMPOSITION (
    decomp_id       VARCHAR(50) NOT NULL,
    version_actual  VARCHAR(50) NOT NULL,
    version_budget  VARCHAR(50) NOT NULL,
    entity_id       VARCHAR(50),
    bu_id           VARCHAR(50),
    product_id      VARCHAR(50),
    period_key      VARCHAR(7) NOT NULL,
    factor_name     VARCHAR(50) NOT NULL,       -- 'VOLUME', 'PRICE', 'MIX', 'FX', etc.
    factor_order    INT NOT NULL,
    factor_value    NUMBER(18,2) NOT NULL,
    total_variance  NUMBER(18,2),
    residual        NUMBER(18,2),               -- should be ~0
    model_used      VARCHAR(50),                -- 'THREE_FACTOR', 'FOUR_FACTOR', 'CUSTOM', etc.
    created_at      TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    CONSTRAINT pk_variance_decomp PRIMARY KEY (decomp_id)
);

ALTER TABLE FDF_MERIDIAN.FACTS.FACT_VARIANCE_DECOMPOSITION
    CLUSTER BY (version_actual, version_budget, period_key);

-- ── Benchmark results table ───────────────────────────────────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.FACT_BENCHMARK_RESULTS (
    benchmark_id    VARCHAR(50) NOT NULL,
    test_name       VARCHAR(100) NOT NULL,
    formula_count   INT,
    intersection_count INT,
    period_count    INT,
    warehouse_size  VARCHAR(10),
    wall_clock_ms   INT,
    rows_processed  INT,
    target_ms       INT,
    passed          BOOLEAN,
    run_at          TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    CONSTRAINT pk_benchmark PRIMARY KEY (benchmark_id)
);

-- ── Formula version history ───────────────────────────────────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.DIM_ACCOUNT_FORMULA_HISTORY (
    history_id      VARCHAR(50) NOT NULL,
    formula_id      VARCHAR(50) NOT NULL,
    account_code    VARCHAR(20) NOT NULL,
    expression      VARCHAR(1000),
    calc_type       VARCHAR(20),
    time_operator   VARCHAR(20),
    changed_by      VARCHAR(100) DEFAULT CURRENT_USER(),
    changed_at      TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    change_reason   VARCHAR(500),
    CONSTRAINT pk_formula_history PRIMARY KEY (history_id)
);

-- ═══════════════════════════════════════════════════════════════
-- PROC_CALCULATE_PLAN_V4: Server-side calc with LAG support
-- ═══════════════════════════════════════════════════════════════

CREATE OR REPLACE PROCEDURE FDF_MERIDIAN.FACTS.PROC_CALCULATE_PLAN_V4(
    p_version_id VARCHAR,
    p_dirty_only BOOLEAN DEFAULT FALSE
)
  RETURNS VARIANT
  LANGUAGE JAVASCRIPT
  EXECUTE AS CALLER
AS
$$
  var stats = { formulas: 0, cells_computed: 0, periods: 0, dirty_skipped: 0, lag_lookups: 0, errors: [] };

  // 1. Load all active formulas
  var formulaRows = snowflake.execute({
    sqlText: "SELECT formula_id, account_code, calc_type, expression, time_operator, alloc_basis, sort_priority FROM FDF_MERIDIAN.FACTS.DIM_ACCOUNT_FORMULA WHERE is_active = TRUE AND (version_scope = 'ALL' OR version_scope = ?) ORDER BY sort_priority",
    binds: [P_VERSION_ID]
  });
  var formulas = [];
  while (formulaRows.next()) {
    formulas.push({
      formulaId: formulaRows.getColumnValue(1),
      accountCode: formulaRows.getColumnValue(2),
      calcType: formulaRows.getColumnValue(3),
      expression: formulaRows.getColumnValue(4),
      timeOperator: formulaRows.getColumnValue(5),
      allocBasis: formulaRows.getColumnValue(6),
      sortPriority: formulaRows.getColumnValue(7)
    });
  }
  stats.formulas = formulas.length;

  // 2. Build dependency graph and topo sort
  var deps = {};  // accountCode -> [dependent accountCodes]
  var refPattern = /\[([^\]]+)\]/g;
  for (var f = 0; f < formulas.length; f++) {
    var formula = formulas[f];
    if (!formula.expression) continue;
    var refs = [];
    var match;
    while ((match = refPattern.exec(formula.expression)) !== null) {
      refs.push(match[1]);
    }
    refPattern.lastIndex = 0;
    deps[formula.accountCode] = refs;
  }

  // Kahn's topo sort
  var inDegree = {};
  var allAccounts = new Set();
  for (var code in deps) {
    allAccounts.add(code);
    if (!inDegree[code]) inDegree[code] = 0;
    for (var i = 0; i < deps[code].length; i++) {
      allAccounts.add(deps[code][i]);
      inDegree[deps[code][i]] = (inDegree[deps[code][i]] || 0);
      inDegree[code] = (inDegree[code] || 0) + 0; // ensure exists
    }
  }
  // Reverse: who depends on whom
  var reverseDeps = {};
  for (var code in deps) {
    for (var i = 0; i < deps[code].length; i++) {
      var dep = deps[code][i];
      if (!reverseDeps[dep]) reverseDeps[dep] = [];
      reverseDeps[dep].push(code);
    }
  }

  var order = [];
  var queue = [];
  for (var code in deps) {
    var deg = 0;
    for (var i = 0; i < deps[code].length; i++) {
      if (deps[deps[code][i]]) deg++;
    }
    if (deg === 0) queue.push(code);
  }
  while (queue.length > 0) {
    var current = queue.shift();
    order.push(current);
    var downstream = reverseDeps[current] || [];
    for (var d = 0; d < downstream.length; d++) {
      // simplified: just add downstream formulas in priority order
      if (order.indexOf(downstream[d]) < 0 && queue.indexOf(downstream[d]) < 0) {
        queue.push(downstream[d]);
      }
    }
  }
  // Fallback: add any formulas not yet in order (by sort_priority)
  for (var f = 0; f < formulas.length; f++) {
    if (order.indexOf(formulas[f].accountCode) < 0) {
      order.push(formulas[f].accountCode);
    }
  }

  // 3. Get all periods for this version, sorted chronologically
  var periodRows = snowflake.execute({
    sqlText: "SELECT DISTINCT period_key FROM FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY WHERE version_id = ? ORDER BY period_key",
    binds: [P_VERSION_ID]
  });
  var periods = [];
  while (periodRows.next()) {
    periods.push(periodRows.getColumnValue(1));
  }
  stats.periods = periods.length;

  // 4. Get all dim-slices (entity × bu combinations)
  var sliceRows = snowflake.execute({
    sqlText: "SELECT DISTINCT entity_id, COALESCE(bu_id, '__ALL__') AS bu FROM FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY WHERE version_id = ?",
    binds: [P_VERSION_ID]
  });
  var slices = [];
  while (sliceRows.next()) {
    slices.push({ entity: sliceRows.getColumnValue(1), bu: sliceRows.getColumnValue(2) });
  }

  // 5. Process each dim-slice × period chronologically
  var batchId = 'V4_' + P_VERSION_ID + '_' + Date.now();

  for (var s = 0; s < slices.length; s++) {
    var slice = slices[s];
    // Ring buffer for LAG: stores last N period values per account
    var lagBuffer = {};  // accountCode -> [periodValues] (oldest first)
    var cumulateBuffer = {};  // accountCode -> running sum

    for (var p = 0; p < periods.length; p++) {
      var period = periods[p];

      // Load current values for this slice+period
      var valRows = snowflake.execute({
        sqlText: "SELECT account_code, value, is_dirty FROM FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY WHERE version_id = ? AND entity_id = ? AND COALESCE(bu_id, '__ALL__') = ? AND period_key = ?",
        binds: [P_VERSION_ID, slice.entity, slice.bu, period]
      });
      var values = {};
      var dirtyAccounts = {};
      while (valRows.next()) {
        values[valRows.getColumnValue(1)] = valRows.getColumnValue(2) || 0;
        if (valRows.getColumnValue(3)) dirtyAccounts[valRows.getColumnValue(1)] = true;
      }

      // Build lagValues map from ring buffer
      var lagValues = {};
      for (var code in lagBuffer) {
        var buf = lagBuffer[code];
        if (buf.length > 0) {
          lagValues[code] = buf[buf.length - 1]; // LAG(1) = last period
          // LAG(n) support: lagValues["code__n"] = buf[buf.length - n]
          for (var n = 1; n <= buf.length; n++) {
            lagValues[code + '__' + n] = buf[buf.length - n];
          }
        }
        // Cumulate value
        if (cumulateBuffer[code] !== undefined) {
          lagValues[code + '__cumulate'] = cumulateBuffer[code];
        }
      }

      // Evaluate formulas in topo order
      for (var o = 0; o < order.length; o++) {
        var accountCode = order[o];
        var formula = null;
        for (var f = 0; f < formulas.length; f++) {
          if (formulas[f].accountCode === accountCode) { formula = formulas[f]; break; }
        }
        if (!formula || formula.calcType === 'INPUT') continue;

        // Dirty-only mode: skip if no dirty inputs
        if (P_DIRTY_ONLY) {
          var hasDirtyInput = false;
          var formulaDeps = deps[accountCode] || [];
          for (var d = 0; d < formulaDeps.length; d++) {
            if (dirtyAccounts[formulaDeps[d]]) { hasDirtyInput = true; break; }
          }
          if (!hasDirtyInput && !dirtyAccounts[accountCode]) {
            stats.dirty_skipped++;
            continue;
          }
        }

        // Simple expression evaluator (handles [REF], +, -, *, /, literals)
        var expr = formula.expression || '';
        var result = 0;
        try {
          // Replace [REF] with values
          var evalExpr = expr.replace(/\[([^\]]+)\]/g, function(match, code) {
            return String(values[code] || 0);
          });

          // Handle LAG function: LAG([ref], n) -> lagValues lookup
          evalExpr = evalExpr.replace(/LAG\(\s*\[?([^\],\)]+)\]?\s*,\s*(\d+)\s*\)/gi, function(match, ref, n) {
            var lagKey = ref + '__' + n;
            stats.lag_lookups++;
            return String(lagValues[lagKey] || lagValues[ref] || 0);
          });

          // Handle CUMULATE: CUMULATE([ref]) -> cumulateBuffer + current
          evalExpr = evalExpr.replace(/CUMULATE\(\s*\[?([^\]\)]+)\]?\s*\)/gi, function(match, ref) {
            return String((cumulateBuffer[ref] || 0) + (values[ref] || 0));
          });

          // Handle RATIO: RATIO([ref]) -> values[ref] / parentTotal
          evalExpr = evalExpr.replace(/RATIO\(\s*\[?([^\]\)]+)\]?\s*\)/gi, function(match, ref) {
            return String(values[ref] || 0);
          });

          // Handle SUM: SUM(a, b, c) -> (a + b + c)
          evalExpr = evalExpr.replace(/SUM\(([^)]+)\)/gi, function(match, args) {
            return '(' + args + ')';
          });

          // Handle IIF: IIF(cond, then, else)
          evalExpr = evalExpr.replace(/IIF\(\s*([^,]+),\s*([^,]+),\s*([^)]+)\)/gi, function(match, cond, thenVal, elseVal) {
            try { return eval(cond) ? thenVal : elseVal; } catch(e) { return elseVal; }
          });

          // Evaluate the cleaned expression
          result = eval(evalExpr);
          if (typeof result !== 'number' || !isFinite(result)) result = 0;
        } catch (e) {
          stats.errors.push('Eval error for ' + accountCode + ': ' + e.message);
          result = 0;
        }

        values[accountCode] = result;
        dirtyAccounts[accountCode] = true; // mark computed value as dirty for downstream
        stats.cells_computed++;

        // Write result back
        snowflake.execute({
          sqlText: "UPDATE FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY SET value = ?, is_dirty = FALSE, last_calc_at = CURRENT_TIMESTAMP(), calc_batch_id = ? WHERE version_id = ? AND entity_id = ? AND COALESCE(bu_id, '__ALL__') = ? AND period_key = ? AND account_code = ?",
          binds: [result, batchId, P_VERSION_ID, slice.entity, slice.bu, period, accountCode]
        });
      }

      // Update ring buffer and cumulate buffer for next period
      for (var code in values) {
        if (!lagBuffer[code]) lagBuffer[code] = [];
        lagBuffer[code].push(values[code]);
        if (lagBuffer[code].length > 12) lagBuffer[code].shift(); // keep max 12 periods

        cumulateBuffer[code] = (cumulateBuffer[code] || 0) + (values[code] || 0);
      }
    }
  }

  // Clear remaining dirty flags
  if (P_DIRTY_ONLY) {
    snowflake.execute({
      sqlText: "UPDATE FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY SET is_dirty = FALSE WHERE version_id = ? AND is_dirty = TRUE",
      binds: [P_VERSION_ID]
    });
  }

  // Audit log
  snowflake.execute({
    sqlText: "INSERT INTO FDF_MERIDIAN.FACTS.CALC_CHANGE_LOG (change_id, change_type, account_code, old_expression, new_expression, changed_by, changed_at) VALUES (?, 'CALC_V4', 'SYSTEM', ?, ?, CURRENT_USER(), CURRENT_TIMESTAMP())",
    binds: ['CALC_' + batchId, 'version=' + P_VERSION_ID + ' dirty_only=' + P_DIRTY_ONLY, JSON.stringify(stats)]
  });

  return stats;
$$;


-- ═══════════════════════════════════════════════════════════════
-- PROC_CALCULATE_PLAN_BATCH: Partitioned calc for large datasets
-- ═══════════════════════════════════════════════════════════════

CREATE OR REPLACE PROCEDURE FDF_MERIDIAN.FACTS.PROC_CALCULATE_PLAN_BATCH(
    p_version_id VARCHAR,
    p_batch_id INT,
    p_total_batches INT
)
  RETURNS VARIANT
  LANGUAGE JAVASCRIPT
  EXECUTE AS CALLER
AS
$$
  // Get all distinct dim-slices for this version
  var sliceRows = snowflake.execute({
    sqlText: "SELECT DISTINCT entity_id, COALESCE(bu_id, '__ALL__') AS bu, ABS(HASH(entity_id || '|' || COALESCE(bu_id, '__ALL__'))) % ? AS batch FROM FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY WHERE version_id = ? HAVING batch = ?",
    binds: [P_TOTAL_BATCHES, P_VERSION_ID, P_BATCH_ID]
  });

  var sliceCount = 0;
  var batchSlices = [];
  while (sliceRows.next()) {
    batchSlices.push({ entity: sliceRows.getColumnValue(1), bu: sliceRows.getColumnValue(2) });
    sliceCount++;
  }

  // Delegate to main V4 proc for this subset
  // In a full implementation, this would inline the calc logic
  // filtering to only the batch's dim-slices.
  // For now, we log the batch assignment.
  return { batch_id: P_BATCH_ID, total_batches: P_TOTAL_BATCHES, slices: sliceCount, status: 'ASSIGNED' };
$$;


-- ═══════════════════════════════════════════════════════════════
-- PROC_MARK_DIRTY: Mark a cell and its downstream dependents
-- Called after a cell edit, before incremental recalc.
-- ═══════════════════════════════════════════════════════════════

CREATE OR REPLACE PROCEDURE FDF_MERIDIAN.FACTS.PROC_MARK_DIRTY(
    p_version_id VARCHAR,
    p_account_code VARCHAR,
    p_entity_id VARCHAR,
    p_period_key VARCHAR
)
  RETURNS VARIANT
  LANGUAGE JAVASCRIPT
  EXECUTE AS CALLER
AS
$$
  // Mark the edited cell as dirty
  snowflake.execute({
    sqlText: "UPDATE FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY SET is_dirty = TRUE WHERE version_id = ? AND account_code = ? AND entity_id = ? AND period_key = ?",
    binds: [P_VERSION_ID, P_ACCOUNT_CODE, P_ENTITY_ID, P_PERIOD_KEY]
  });

  // Find all downstream dependents from the formula DAG
  var formulaRows = snowflake.execute({
    sqlText: "SELECT account_code, expression FROM FDF_MERIDIAN.FACTS.DIM_ACCOUNT_FORMULA WHERE is_active = TRUE AND expression LIKE '%[' || ? || ']%'",
    binds: [P_ACCOUNT_CODE]
  });

  var downstream = [];
  while (formulaRows.next()) {
    downstream.push(formulaRows.getColumnValue(1));
  }

  // Recursively mark downstream as dirty
  var marked = 1;
  for (var i = 0; i < downstream.length; i++) {
    snowflake.execute({
      sqlText: "UPDATE FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY SET is_dirty = TRUE WHERE version_id = ? AND account_code = ? AND entity_id = ? AND period_key = ?",
      binds: [P_VERSION_ID, downstream[i], P_ENTITY_ID, P_PERIOD_KEY]
    });
    marked++;

    // Recurse: find formulas depending on this downstream account
    var nextLevel = snowflake.execute({
      sqlText: "SELECT account_code FROM FDF_MERIDIAN.FACTS.DIM_ACCOUNT_FORMULA WHERE is_active = TRUE AND expression LIKE '%[' || ? || ']%'",
      binds: [downstream[i]]
    });
    while (nextLevel.next()) {
      var next = nextLevel.getColumnValue(1);
      if (downstream.indexOf(next) < 0) downstream.push(next);
    }
  }

  return { marked_dirty: marked, account: P_ACCOUNT_CODE, downstream: downstream };
$$;


-- ═══════════════════════════════════════════════════════════════
-- PROC_VARIANCE_DECOMPOSE: N-factor revenue variance decomposition
-- Uses sequential substitution method (Laspeyres-style).
-- ═══════════════════════════════════════════════════════════════

CREATE OR REPLACE PROCEDURE FDF_MERIDIAN.FACTS.PROC_VARIANCE_DECOMPOSE(
    p_version_actual VARCHAR,
    p_version_budget VARCHAR,
    p_model VARCHAR DEFAULT 'THREE_FACTOR'  -- 'TWO_FACTOR', 'THREE_FACTOR', 'FOUR_FACTOR'
)
  RETURNS VARIANT
  LANGUAGE JAVASCRIPT
  EXECUTE AS CALLER
AS
$$
  var stats = { lines_processed: 0, factors: [], total_residual: 0 };

  // Get revenue lines at lowest intersection for both versions
  var actualRows = snowflake.execute({
    sqlText: "SELECT entity_id, COALESCE(bu_id, '__ALL__') AS bu, period_key, SUM(value) AS revenue, SUM(CASE WHEN account_code LIKE '%vol%' OR account_code LIKE 'STAT-001%' THEN value ELSE 0 END) AS volume, SUM(CASE WHEN account_code LIKE '%price%' OR account_code LIKE 'STAT-002%' THEN value ELSE 0 END) AS price FROM FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY WHERE version_id = ? AND account_code IN (SELECT account_code FROM FDF_MERIDIAN.FACTS.DIM_ACCOUNT WHERE account_type = 'IS' AND statement_section = 'Revenue') GROUP BY entity_id, bu_id, period_key ORDER BY entity_id, bu_id, period_key",
    binds: [P_VERSION_ACTUAL]
  });

  var actuals = [];
  while (actualRows.next()) {
    actuals.push({
      entity: actualRows.getColumnValue(1),
      bu: actualRows.getColumnValue(2),
      period: actualRows.getColumnValue(3),
      revenue: actualRows.getColumnValue(4) || 0,
      volume: actualRows.getColumnValue(5) || 0,
      price: actualRows.getColumnValue(6) || 0
    });
  }

  var budgetRows = snowflake.execute({
    sqlText: "SELECT entity_id, COALESCE(bu_id, '__ALL__') AS bu, period_key, SUM(value) AS revenue, SUM(CASE WHEN account_code LIKE '%vol%' OR account_code LIKE 'STAT-001%' THEN value ELSE 0 END) AS volume, SUM(CASE WHEN account_code LIKE '%price%' OR account_code LIKE 'STAT-002%' THEN value ELSE 0 END) AS price FROM FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY WHERE version_id = ? AND account_code IN (SELECT account_code FROM FDF_MERIDIAN.FACTS.DIM_ACCOUNT WHERE account_type = 'IS' AND statement_section = 'Revenue') GROUP BY entity_id, bu_id, period_key ORDER BY entity_id, bu_id, period_key",
    binds: [P_VERSION_BUDGET]
  });

  var budgets = {};
  while (budgetRows.next()) {
    var key = budgetRows.getColumnValue(1) + '|' + budgetRows.getColumnValue(2) + '|' + budgetRows.getColumnValue(3);
    budgets[key] = {
      revenue: budgetRows.getColumnValue(4) || 0,
      volume: budgetRows.getColumnValue(5) || 0,
      price: budgetRows.getColumnValue(6) || 0
    };
  }

  // Sequential substitution for each line
  for (var i = 0; i < actuals.length; i++) {
    var a = actuals[i];
    var key = a.entity + '|' + a.bu + '|' + a.period;
    var b = budgets[key] || { revenue: 0, volume: 0, price: 0 };

    var totalVar = a.revenue - b.revenue;
    var volEffect = 0, priceEffect = 0, mixEffect = 0;

    if (P_MODEL === 'TWO_FACTOR' || P_MODEL === 'THREE_FACTOR' || P_MODEL === 'FOUR_FACTOR') {
      // Volume effect: (Actual Volume - Budget Volume) × Budget Price
      volEffect = (a.volume - b.volume) * (b.price || 1);
      // Price effect: (Actual Price - Budget Price) × Budget Volume
      priceEffect = (a.price - b.price) * (b.volume || 1);
      // Mix/residual
      mixEffect = totalVar - volEffect - priceEffect;
    }

    var decompId = P_VERSION_ACTUAL + '_' + P_VERSION_BUDGET + '_' + key.replace(/\|/g, '_');
    var factors = [
      { name: 'VOLUME', order: 1, value: volEffect },
      { name: 'PRICE', order: 2, value: priceEffect },
    ];
    if (P_MODEL !== 'TWO_FACTOR') {
      factors.push({ name: 'MIX', order: 3, value: mixEffect });
    }

    var residual = totalVar;
    for (var fi = 0; fi < factors.length; fi++) {
      residual -= factors[fi].value;

      snowflake.execute({
        sqlText: "INSERT INTO FDF_MERIDIAN.FACTS.FACT_VARIANCE_DECOMPOSITION (decomp_id, version_actual, version_budget, entity_id, bu_id, period_key, factor_name, factor_order, factor_value, total_variance, residual, model_used) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        binds: [decompId + '_' + factors[fi].name, P_VERSION_ACTUAL, P_VERSION_BUDGET, a.entity, a.bu, a.period, factors[fi].name, factors[fi].order, factors[fi].value, totalVar, residual, P_MODEL]
      });
    }

    stats.lines_processed++;
    stats.total_residual += Math.abs(residual);
  }

  stats.factors = P_MODEL === 'TWO_FACTOR' ? ['VOLUME', 'PRICE'] : ['VOLUME', 'PRICE', 'MIX'];
  return stats;
$$;
