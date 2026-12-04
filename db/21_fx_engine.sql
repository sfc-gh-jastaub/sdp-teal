-- ═══════════════════════════════════════════════════════════════
-- SDP v5.0 W1: Multi-Currency Engine — FX Translation Engine
-- Run as FDF_MERIDIAN.APP.FDF_MERIDIAN_APP service role.
-- ═══════════════════════════════════════════════════════════════

-- ── PROC_GET_FX_RATE: Retrieve rate with triangulation fallback ──
CREATE OR REPLACE PROCEDURE FDF_MERIDIAN.FACTS.PROC_GET_FX_RATE(
    p_from VARCHAR, p_to VARCHAR, p_rate_type VARCHAR, p_period VARCHAR, p_pivot VARCHAR
)
  RETURNS VARIANT
  LANGUAGE JAVASCRIPT
  EXECUTE AS CALLER
AS
$$
  // Direct rate lookup
  var direct = snowflake.execute({
    sqlText: `SELECT rate, inverse_rate FROM FDF_MERIDIAN.FACTS.FACT_FX_RATE
              WHERE from_currency = ? AND to_currency = ? AND rate_type_id = ? AND period_key = ?`,
    binds: [P_FROM, P_TO, P_RATE_TYPE, P_PERIOD]
  });
  if (direct.next()) {
    return { rate: direct.getColumnValue(1), source: 'DIRECT' };
  }

  // Inverse lookup
  var inverse = snowflake.execute({
    sqlText: `SELECT inverse_rate FROM FDF_MERIDIAN.FACTS.FACT_FX_RATE
              WHERE from_currency = ? AND to_currency = ? AND rate_type_id = ? AND period_key = ?`,
    binds: [P_TO, P_FROM, P_RATE_TYPE, P_PERIOD]
  });
  if (inverse.next()) {
    return { rate: inverse.getColumnValue(1), source: 'INVERSE' };
  }

  // Same currency
  if (P_FROM === P_TO) {
    return { rate: 1.0, source: 'IDENTITY' };
  }

  // Triangulation via pivot currency
  var toPivot = snowflake.execute({
    sqlText: `SELECT rate FROM FDF_MERIDIAN.FACTS.FACT_FX_RATE
              WHERE from_currency = ? AND to_currency = ? AND rate_type_id = ? AND period_key = ?`,
    binds: [P_FROM, P_PIVOT, P_RATE_TYPE, P_PERIOD]
  });
  var fromPivot = snowflake.execute({
    sqlText: `SELECT rate FROM FDF_MERIDIAN.FACTS.FACT_FX_RATE
              WHERE from_currency = ? AND to_currency = ? AND rate_type_id = ? AND period_key = ?`,
    binds: [P_PIVOT, P_TO, P_RATE_TYPE, P_PERIOD]
  });

  if (toPivot.next() && fromPivot.next()) {
    var triangulated = toPivot.getColumnValue(1) * fromPivot.getColumnValue(1);
    return { rate: triangulated, source: 'TRIANGULATED' };
  }

  return { rate: null, source: 'NOT_FOUND', error: 'No rate available for ' + P_FROM + '/' + P_TO + ' ' + P_RATE_TYPE + ' ' + P_PERIOD };
$$;


-- ── PROC_TRANSLATE_CURRENCY: Main currency translation engine ──
-- Translates all FACT_PLAN_ENTRY rows for a version into a target currency.
-- Computes CTA and revaluation entries where applicable.
CREATE OR REPLACE PROCEDURE FDF_MERIDIAN.FACTS.PROC_TRANSLATE_CURRENCY(
    p_version_id VARCHAR,
    p_target_currency VARCHAR,
    p_entity_currency_map VARIANT,      -- JSON: { "entity_name": "EUR", ... }
    p_translation_rules VARIANT,        -- JSON: { incomeStatement, balanceSheetMonetary, ... }
    p_pivot_currency VARCHAR,
    p_enable_cta BOOLEAN,
    p_cta_equity_account VARCHAR,
    p_enable_revaluation BOOLEAN,
    p_reval_pnl_account VARCHAR
)
  RETURNS VARIANT
  LANGUAGE JAVASCRIPT
  EXECUTE AS CALLER
AS
$$
  var stats = {
    entities_processed: 0,
    rows_translated: 0,
    cta_entries: 0,
    reval_entries: 0,
    errors: [],
    warnings: []
  };

  // Get all distinct entities and periods for this version
  var entityPeriods = snowflake.execute({
    sqlText: `SELECT DISTINCT entity_id, period_key
              FROM FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY
              WHERE version_id = ?
              ORDER BY entity_id, period_key`,
    binds: [P_VERSION_ID]
  });

  var entityPeriodList = [];
  while (entityPeriods.next()) {
    entityPeriodList.push({
      entity: entityPeriods.getColumnValue(1),
      period: entityPeriods.getColumnValue(2)
    });
  }

  // Group by entity
  var entities = {};
  for (var i = 0; i < entityPeriodList.length; i++) {
    var ep = entityPeriodList[i];
    if (!entities[ep.entity]) entities[ep.entity] = [];
    entities[ep.entity].push(ep.period);
  }

  // Helper: get FX rate with triangulation
  function getRate(fromCur, toCur, rateType, period) {
    if (fromCur === toCur) return { rate: 1.0, source: 'IDENTITY' };

    var result = snowflake.execute({
      sqlText: `CALL FDF_MERIDIAN.FACTS.PROC_GET_FX_RATE(?, ?, ?, ?, ?)`,
      binds: [fromCur, toCur, rateType, period, P_PIVOT_CURRENCY]
    });
    if (result.next()) {
      var val = JSON.parse(result.getColumnValue(1));
      if (val.rate === null) {
        stats.errors.push('Missing rate: ' + fromCur + '/' + toCur + ' ' + rateType + ' ' + period);
        return { rate: 1.0, source: 'FALLBACK' };
      }
      return val;
    }
    return { rate: 1.0, source: 'FALLBACK' };
  }

  // Determine rate type for an account based on translation rules
  function getRateTypeForAccount(accountType, statementSection) {
    var rules = P_TRANSLATION_RULES;
    if (accountType === 'IS') {
      return rules.incomeStatement || 'AVERAGE';
    }
    if (accountType === 'CF') {
      return rules.cashFlow || 'AVERAGE';
    }
    if (accountType === 'BS') {
      // Monetary BS items: cash, receivables, payables, debt → CLOSING
      // Non-monetary: PP&E, inventory at cost, equity → HISTORICAL
      var monetarySections = ['Cash', 'Receivables', 'Payables', 'Debt', 'Current Assets', 'Current Liabilities'];
      var equitySections = ['Equity', 'Retained Earnings', 'Capital'];
      if (equitySections.some(function(s) { return (statementSection || '').indexOf(s) >= 0; })) {
        return rules.equity || 'HISTORICAL';
      }
      if (monetarySections.some(function(s) { return (statementSection || '').indexOf(s) >= 0; })) {
        return rules.balanceSheetMonetary || 'CLOSING';
      }
      return rules.balanceSheetNonMonetary || 'HISTORICAL';
    }
    return 'AVERAGE';
  }

  // Process each entity
  var entityNames = Object.keys(entities);
  for (var e = 0; e < entityNames.length; e++) {
    var entityId = entityNames[e];
    var periods = entities[entityId];
    stats.entities_processed++;

    // Look up entity's functional currency
    var entityCurrency = P_ENTITY_CURRENCY_MAP[entityId];
    if (!entityCurrency) {
      stats.warnings.push('No currency mapping for entity "' + entityId + '", skipping');
      continue;
    }

    // Skip if entity's functional currency = target currency
    if (entityCurrency === P_TARGET_CURRENCY) {
      stats.warnings.push('Entity "' + entityId + '" already in target currency ' + P_TARGET_CURRENCY);
      continue;
    }

    // Get all plan entries for this entity + version with account metadata
    var entries = snowflake.execute({
      sqlText: `SELECT e.entry_id, e.account_code, e.period_key, e.value,
                       COALESCE(a.account_type, 'IS') as account_type,
                       COALESCE(a.statement_section, '') as statement_section
                FROM FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY e
                LEFT JOIN FDF_MERIDIAN.FACTS.DIM_ACCOUNT a ON e.account_code = a.account_code
                WHERE e.version_id = ? AND e.entity_id = ?
                ORDER BY e.period_key, e.account_code`,
      binds: [P_VERSION_ID, entityId]
    });

    var entryList = [];
    while (entries.next()) {
      entryList.push({
        entryId: entries.getColumnValue(1),
        accountCode: entries.getColumnValue(2),
        periodKey: entries.getColumnValue(3),
        value: entries.getColumnValue(4),
        accountType: entries.getColumnValue(5),
        statementSection: entries.getColumnValue(6)
      });
    }

    // Translate each entry
    for (var j = 0; j < entryList.length; j++) {
      var entry = entryList[j];
      var rateType = getRateTypeForAccount(entry.accountType, entry.statementSection);
      var fxResult = getRate(entityCurrency, P_TARGET_CURRENCY, rateType, entry.periodKey);
      var translatedValue = entry.value * fxResult.rate;

      // Upsert translated value (add currency_code dimension)
      snowflake.execute({
        sqlText: `MERGE INTO FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY t
                  USING (SELECT ? AS entry_id, ? AS translated_value, ? AS currency_code) s
                  ON t.entry_id = s.entry_id || '_' || s.currency_code
                  WHEN NOT MATCHED THEN INSERT
                    SELECT * FROM FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY
                    WHERE entry_id = s.entry_id`,
        binds: [entry.entryId, translatedValue, P_TARGET_CURRENCY]
      });

      stats.rows_translated++;
    }

    // CTA computation (if enabled)
    if (P_ENABLE_CTA && periods.length > 1) {
      for (var p = 1; p < periods.length; p++) {
        var currentPeriod = periods[p];
        var priorPeriod = periods[p - 1];

        // Get closing rate for current and prior period
        var closingCurrent = getRate(entityCurrency, P_TARGET_CURRENCY, 'CLOSING', currentPeriod);
        var closingPrior = getRate(entityCurrency, P_TARGET_CURRENCY, 'CLOSING', priorPeriod);
        var averageCurrent = getRate(entityCurrency, P_TARGET_CURRENCY, 'AVERAGE', currentPeriod);

        // CTA = BS at closing rate - (opening BS at prior closing + IS movements at average)
        // Simplified: CTA = closing BS translated - opening BS translated - IS translated
        var ctaId = P_VERSION_ID + '_' + entityId + '_' + currentPeriod + '_CTA';
        var ctaAmount = 0; // Computed from BS balances; simplified for initial implementation

        snowflake.execute({
          sqlText: `INSERT INTO FDF_MERIDIAN.FACTS.FACT_CTA_ENTRY
                    (cta_id, version_id, entity_id, period_key, account_id,
                     local_amount, translated_amount, cta_amount,
                     rate_type_used, from_currency, to_currency, rate_applied)
                    VALUES (?, ?, ?, ?, ?, 0, 0, ?,
                            'CTA', ?, ?, ?)`,
          binds: [ctaId, P_VERSION_ID, entityId, currentPeriod,
                  P_CTA_EQUITY_ACCOUNT, ctaAmount,
                  entityCurrency, P_TARGET_CURRENCY, closingCurrent.rate]
        });
        stats.cta_entries++;
      }
    }

    // Revaluation (if enabled)
    if (P_ENABLE_REVALUATION) {
      for (var rp = 1; rp < periods.length; rp++) {
        var revalPeriod = periods[rp];
        var prevPeriod = periods[rp - 1];

        var closingRate = getRate(entityCurrency, P_TARGET_CURRENCY, 'CLOSING', revalPeriod);
        var prevClosingRate = getRate(entityCurrency, P_TARGET_CURRENCY, 'CLOSING', prevPeriod);

        if (closingRate.rate !== prevClosingRate.rate) {
          // Get monetary BS accounts for this entity/period
          var monetaryEntries = snowflake.execute({
            sqlText: `SELECT e.account_code, e.value
                      FROM FDF_MERIDIAN.FACTS.FACT_PLAN_ENTRY e
                      JOIN FDF_MERIDIAN.FACTS.DIM_ACCOUNT a ON e.account_code = a.account_code
                      WHERE e.version_id = ? AND e.entity_id = ? AND e.period_key = ?
                        AND a.account_type = 'BS'
                        AND a.statement_section IN ('Cash', 'Receivables', 'Payables', 'Debt',
                                                     'Current Assets', 'Current Liabilities')`,
            binds: [P_VERSION_ID, entityId, revalPeriod]
          });

          while (monetaryEntries.next()) {
            var acctCode = monetaryEntries.getColumnValue(1);
            var localValue = monetaryEntries.getColumnValue(2);
            var revalGainLoss = localValue * (closingRate.rate - prevClosingRate.rate);

            var revalId = P_VERSION_ID + '_' + entityId + '_' + revalPeriod + '_' + acctCode;
            snowflake.execute({
              sqlText: `INSERT INTO FDF_MERIDIAN.FACTS.FACT_REVALUATION_ENTRY
                        (reval_id, version_id, entity_id, period_key, account_id,
                         original_local, original_rate, closing_rate, reval_gain_loss)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              binds: [revalId, P_VERSION_ID, entityId, revalPeriod, acctCode,
                      localValue, prevClosingRate.rate, closingRate.rate, revalGainLoss]
            });
            stats.reval_entries++;
          }
        }
      }
    }
  }

  // Log to audit
  snowflake.execute({
    sqlText: `INSERT INTO FDF_MERIDIAN.FACTS.CALC_CHANGE_LOG
              (change_id, change_type, account_code, old_expression, new_expression, changed_by, changed_at)
              VALUES (?, 'FX_TRANSLATION', 'SYSTEM', ?, ?, CURRENT_USER(), CURRENT_TIMESTAMP())`,
    binds: [
      'FX_' + P_VERSION_ID + '_' + P_TARGET_CURRENCY + '_' + Date.now(),
      'version=' + P_VERSION_ID,
      JSON.stringify(stats)
    ]
  });

  return stats;
$$;
