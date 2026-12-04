-- ═══════════════════════════════════════════════════════════════════════
-- SDP_INSUREME — Finance semantic view for the Cortex Agent (FINANCE_AGENT)
-- Grain: version x fiscal period x legal entity x line of business x product x region x customer geography x account.
-- Source: V_PLAN_COMPOSED (Actuals / Budget / Q3 Forecast; forecast = actuals to 2026-09 + forecast from 2026-10).
-- Sign convention in the data: revenue positive, reinsurance ceded negative, costs and tax positive.
-- ═══════════════════════════════════════════════════════════════════════
CREATE OR REPLACE SEMANTIC VIEW SDP_INSUREME.PUBLIC.SV_PRUDENTIAL_FINANCE

  TABLES (
    plan AS SDP_INSUREME.PUBLIC.V_PLAN_COMPOSED
      WITH SYNONYMS ('financial plan', 'P&L', 'actuals and forecast', 'budget')
      COMMENT = 'Monthly Prudential plc financials by version (Actuals, Budget, Q3 Forecast), legal entity, line of business, product, region and customer geography. Amounts in USD.',
    accounts AS SDP_INSUREME.PUBLIC.DIM_ACCOUNT
      PRIMARY KEY (account_code)
      WITH SYNONYMS ('chart of accounts', 'GL accounts')
      COMMENT = 'IFRS 17 chart of accounts: income statement, balance sheet and cash flow lines'
  )

  RELATIONSHIPS (
    plan_to_account AS plan (account_code) REFERENCES accounts
  )

  FACTS (
    plan.amount_usd AS amount
      COMMENT = 'Raw amount in USD as stored (costs positive, reinsurance ceded negative)',
    plan.revenue_amt AS CASE WHEN account_code IN ('rev-gross', 'rev-ded') THEN amount ELSE 0 END,
    plan.gross_revenue_amt AS CASE WHEN account_code = 'rev-gross' THEN amount ELSE 0 END,
    plan.reinsurance_ceded_amt AS CASE WHEN account_code = 'rev-ded' THEN -amount ELSE 0 END,
    plan.ise_amt AS CASE WHEN account_code IN ('cogs-mat', 'cogs-lab', 'cogs-oh') THEN amount ELSE 0 END,
    plan.claims_amt AS CASE WHEN account_code = 'cogs-mat' THEN amount ELSE 0 END,
    plan.acquisition_amt AS CASE WHEN account_code = 'cogs-lab' THEN amount ELSE 0 END,
    plan.attributable_amt AS CASE WHEN account_code = 'cogs-oh' THEN amount ELSE 0 END,
    plan.opex_amt AS CASE WHEN account_code IN ('opex-sm', 'opex-rd', 'opex-ga') THEN amount ELSE 0 END,
    plan.da_amt AS CASE WHEN account_code IN ('da-plants', 'da-facilities', 'da-tech') THEN amount ELSE 0 END,
    plan.nonop_amt AS CASE account_code WHEN 'nonop-ii' THEN amount WHEN 'nonop-ie' THEN -amount WHEN 'nonop-oth' THEN amount ELSE 0 END,
    plan.tax_amt AS CASE WHEN account_code = 'tax' THEN amount ELSE 0 END,
    plan.bs_amt AS CASE WHEN module = 'balance-sheet' THEN amount ELSE 0 END,
    plan.cf_amt AS CASE WHEN module = 'cash-flow' THEN amount ELSE 0 END
  )

  DIMENSIONS (
    plan.version_name AS version_name
      WITH SYNONYMS ('scenario', 'plan version', 'version')
      COMMENT = 'Planning version. Actuals = booked results (closed months only, through Sep 2026). Budget = the approved annual budget (AOP). Q3 Forecast = latest estimate: actuals for Jan-Sep 2026 plus forecast for Oct 2026 onward. Always filter to exactly one version per figure.'
      SAMPLE_VALUES ('Actuals', 'Budget', 'Q3 Forecast')
      IS_ENUM,
    plan.data_source AS source
      COMMENT = 'Origin of the row inside a version: ACT = booked actual, FCST = forecast month, PLAN = budget'
      SAMPLE_VALUES ('ACT', 'FCST', 'PLAN')
      IS_ENUM,
    plan.fiscal_year AS fiscal_year
      WITH SYNONYMS ('year', 'FY')
      COMMENT = 'Fiscal year (calendar year, January to December). Data covers 2024-2027.',
    plan.fiscal_quarter AS quarter
      WITH SYNONYMS ('quarter')
      COMMENT = 'Fiscal quarter within the fiscal year'
      SAMPLE_VALUES ('Q1', 'Q2', 'Q3', 'Q4')
      IS_ENUM,
    plan.period AS period
      WITH SYNONYMS ('month', 'period')
      COMMENT = 'Accounting month as YYYY-MM text, for example 2026-09',
    plan.period_month AS TO_DATE(period || '-01')
      COMMENT = 'First day of the accounting month (DATE), for monthly trends',
    plan.legal_entity AS dim_primary
      WITH SYNONYMS ('entity', 'market', 'country', 'business unit')
      COMMENT = 'Legal entity / market. CITIC-Prudential Life is the Mainland China joint venture. Growth Markets & Other covers Vietnam, Thailand, Philippines, Taiwan, India and Africa.'
      SAMPLE_VALUES ('Prudential Hong Kong Ltd', 'Prudential Singapore Pte Ltd', 'Prudential Malaysia Bhd', 'PT Prudential Life Assurance', 'CITIC-Prudential Life (JV)', 'Growth Markets & Other')
      IS_ENUM,
    plan.line_of_business AS dim_secondary
      WITH SYNONYMS ('LOB', 'business line', 'segment')
      COMMENT = 'Line of business'
      SAMPLE_VALUES ('Health & Protection', 'Participating Savings', 'Non-Par & Linked Savings', 'Eastspring Asset Management')
      IS_ENUM,
    plan.product AS dim_tertiary
      COMMENT = 'Product. Only revenue and insurance service expense rows carry a product; other P&L rows show ALL.'
      SAMPLE_VALUES ('Medical & Health', 'Critical Illness', 'Term & Protection', 'Takaful & Syariah', 'Participating Endowment', 'Multi-Currency Legacy', 'Investment-Linked (ILP)', 'Indexed & Universal Life', 'Non-Par Endowment', 'Retail Funds', 'Institutional Mandates', 'ALL'),
    plan.region AS dim_quaternary
      WITH SYNONYMS ('geography region')
      COMMENT = 'Reporting region of the legal entity'
      SAMPLE_VALUES ('Greater China', 'ASEAN', 'India, Africa & Other')
      IS_ENUM,
    plan.customer_geography AS dim_5
      WITH SYNONYMS ('customer origin', 'MCV', 'Mainland China visitors')
      COMMENT = 'Where the customer comes from. Only revenue and insurance service expense rows carry it; other rows show ALL.'
      SAMPLE_VALUES ('Domestic Customers', 'Mainland China Visitors', 'Other Cross-Border', 'ALL')
      IS_ENUM,
    plan.module AS module
      COMMENT = 'Planning module the row belongs to'
      SAMPLE_VALUES ('revenue', 'cogs', 'opex', 'da', 'non-operating', 'tax', 'balance-sheet', 'cash-flow')
      IS_ENUM,
    plan.account_code AS account_code
      COMMENT = 'Leaf account code, for example rev-gross, cogs-mat, opex-sm',
    accounts.account_name AS account_name
      WITH SYNONYMS ('line item', 'account')
      COMMENT = 'Account name, for example Claims & Benefits Incurred',
    accounts.statement_type AS account_type
      COMMENT = 'Statement the account belongs to: IS income statement, BS balance sheet, CF cash flow, STAT statistical'
      SAMPLE_VALUES ('IS', 'BS', 'CF', 'STAT')
      IS_ENUM,
    accounts.parent_account AS parent_account_code
      COMMENT = 'Parent (group) account code, for example cogs or opex-excl'
  )

  METRICS (
    plan.total_revenue AS SUM(plan.revenue_amt)
      WITH SYNONYMS ('revenue', 'net revenue', 'insurance revenue net of reinsurance', 'sales')
      COMMENT = 'Total revenue net of reinsurance: insurance revenue and asset management income minus reinsurance premiums ceded (USD)',
    plan.gross_revenue AS SUM(plan.gross_revenue_amt)
      WITH SYNONYMS ('gross insurance revenue')
      COMMENT = 'Insurance revenue and asset management income before reinsurance (USD)',
    plan.reinsurance_ceded AS SUM(plan.reinsurance_ceded_amt)
      COMMENT = 'Reinsurance premiums ceded, shown as a positive cost (USD)',
    plan.insurance_service_expenses AS SUM(plan.ise_amt)
      WITH SYNONYMS ('ISE', 'cost of sales', 'COGS')
      COMMENT = 'Insurance service expenses: claims and benefits + acquisition cash flow amortisation + other attributable expenses (USD)',
    plan.claims_and_benefits AS SUM(plan.claims_amt)
      WITH SYNONYMS ('claims', 'medical claims', 'benefits')
      COMMENT = 'Claims and benefits incurred (USD)',
    plan.acquisition_cost_amortisation AS SUM(plan.acquisition_amt)
      WITH SYNONYMS ('commissions', 'acquisition costs')
      COMMENT = 'Amortisation of insurance acquisition cash flows, mainly agency and bancassurance commissions (USD)',
    plan.other_attributable_expenses AS SUM(plan.attributable_amt)
      WITH SYNONYMS ('onerous losses', 'attributable expenses')
      COMMENT = 'Other directly attributable expenses and onerous contract losses (USD)',
    plan.operating_expenses AS SUM(plan.opex_amt)
      WITH SYNONYMS ('opex', 'non-attributable expenses', 'overheads')
      COMMENT = 'Non-attributable operating expenses: distribution and partnerships, technology, actuarial/finance/risk and group centre (USD)',
    plan.depreciation_amortisation AS SUM(plan.da_amt)
      WITH SYNONYMS ('D&A')
      COMMENT = 'Depreciation and amortisation (USD)',
    plan.net_investment_result AS SUM(plan.nonop_amt)
      COMMENT = 'Shareholder investment return minus interest on core structural borrowings plus FX and short-term fluctuations (USD)',
    plan.tax_charge AS SUM(plan.tax_amt)
      WITH SYNONYMS ('tax')
      COMMENT = 'Tax charge (USD)',
    plan.cash_flow_amount AS SUM(plan.cf_amt)
      COMMENT = 'Cash flow line amount (USD); use with account_name for cash flow lines',
    plan.balance_sheet_amount NON ADDITIVE BY (plan.period_month) AS SUM(plan.bs_amt)
      COMMENT = 'Balance sheet closing balance at the latest month in the selection (USD); use with account_name',

    service_result AS plan.total_revenue - plan.insurance_service_expenses
      WITH SYNONYMS ('insurance service result', 'gross profit', 'gross margin')
      COMMENT = 'Insurance and asset management service result = total revenue - insurance service expenses (USD)',
    adjusted_operating_profit AS plan.total_revenue - plan.insurance_service_expenses - plan.operating_expenses - plan.depreciation_amortisation
      WITH SYNONYMS ('AOP', 'operating profit', 'EBIT', 'adjusted operating profit before tax')
      COMMENT = 'Adjusted operating profit = service result - non-attributable opex - D&A (USD)',
    profit_before_tax AS adjusted_operating_profit + plan.net_investment_result
      WITH SYNONYMS ('PBT')
      COMMENT = 'Profit before tax = adjusted operating profit + net investment result and financing (USD)',
    profit_after_tax AS profit_before_tax - plan.tax_charge
      WITH SYNONYMS ('net income', 'PAT', 'net profit')
      COMMENT = 'Profit after tax (USD)',
    service_result_margin AS DIV0(service_result, plan.total_revenue)
      COMMENT = 'Service result as a share of total revenue (ratio, 0.45 = 45%)',
    adjusted_operating_margin AS DIV0(adjusted_operating_profit, plan.total_revenue)
      WITH SYNONYMS ('operating margin', 'AOP margin')
      COMMENT = 'Adjusted operating profit as a share of total revenue (ratio)',
    claims_ratio AS DIV0(plan.claims_and_benefits, plan.total_revenue)
      WITH SYNONYMS ('loss ratio', 'benefits ratio')
      COMMENT = 'Claims and benefits as a share of total revenue (ratio)',
    expense_ratio AS DIV0(plan.operating_expenses, plan.total_revenue)
      COMMENT = 'Non-attributable operating expenses as a share of total revenue (ratio)'
  )

  COMMENT = 'Prudential plc finance plan: P&L (IFRS 17 presentation), balance sheet and cash flow by version, month, market, line of business, product, region and customer geography. Demo data calibrated to public FY2025 results; amounts in USD.'

  AI_SQL_GENERATION 'VERSION RULE: every query must filter version_name to exactly one value unless the user explicitly asks to compare versions; never sum across versions. Use Actuals for booked history, Budget for the plan/AOP/target, and Q3 Forecast for the latest outlook or full-year landing (it already contains actuals for Jan-Sep 2026 and forecast for Oct-Dec 2026). Current fiscal year is 2026 and books are closed through 2026-09. When comparing versions, pivot them into separate columns (for example Q3 Forecast vs Budget) and add an absolute and percentage variance. For year-to-date questions use periods 2026-01 to 2026-09. Product and customer_geography are only populated on revenue and insurance service expense rows; do not filter profit metrics by product or customer_geography. Report money in USD millions rounded to one decimal; ratios as percentages with one decimal.'

  AI_QUESTION_CATEGORIZATION 'Questions about new business profit, APE, CSM, GWS capital or persistency are not in this model: say the planning model covers the P&L, balance sheet and cash flow, and offer the closest P&L view (for example revenue or adjusted operating profit by market).';
