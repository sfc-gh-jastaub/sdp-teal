-- ═══════════════════════════════════════════════════════════════
-- FDF Meridian: Semantic View for Admin Agent
-- Grounds Cortex Analyst / the agent so it can only reference
-- valid accounts & calcs from the vocabulary.
-- Run as FDF_MERIDIAN.APP.FDF_MERIDIAN_APP service role.
-- ═══════════════════════════════════════════════════════════════

CREATE OR REPLACE SEMANTIC VIEW FDF_MERIDIAN.FACTS.FDF_CALC_SEMANTIC_VIEW

  TABLES (
    accounts AS FDF_MERIDIAN.FACTS.DIM_ACCOUNT
      PRIMARY KEY (account_code)
      WITH SYNONYMS ('chart of accounts', 'COA', 'line items', 'P&L accounts'),
    calcs AS FDF_MERIDIAN.FACTS.DIM_CALC_DEFINITION
      PRIMARY KEY (calc_id)
      WITH SYNONYMS ('calc definitions', 'formulas', 'calculation logic')
  )

  RELATIONSHIPS (
    calcs (account_code) REFERENCES accounts
  )

  DIMENSIONS (
    accounts.account_code_dim AS account_code
      COMMENT = 'Unique 4-digit code for each line item',
    accounts.account_name_dim AS account_name
      WITH SYNONYMS = ('line item', 'account', 'metric name')
      COMMENT = 'Human-readable line item name',
    accounts.account_type_dim AS account_type
      WITH SYNONYMS = ('statement type')
      COMMENT = 'IS (Income Statement), BS (Balance Sheet), or CF (Cash Flow)',
    accounts.statement_section_dim AS statement_section
      COMMENT = 'Grouping within the statement',
    accounts.parent_account_dim AS parent_account_code
      COMMENT = 'Parent in the account hierarchy',
    accounts.is_leaf_dim AS is_leaf
      COMMENT = 'TRUE = GL-sourced; FALSE = calculated subtotal',
    calcs.calc_id_dim AS calc_id
      COMMENT = 'Unique identifier for each calculation definition',
    calcs.expression_dim AS expression
      WITH SYNONYMS = ('formula', 'calculation', 'logic')
      COMMENT = 'Business-friendly formula referencing account codes',
    calcs.section_dim AS statement_section
      COMMENT = 'Statement section grouping for the calc',
    calcs.rationale_dim AS rationale
      COMMENT = 'Business justification for the formula',
    calcs.is_active_dim AS is_active
      COMMENT = 'Whether this calc is currently in production'
  )

  METRICS (
    calcs.calc_count AS COUNT(calc_id)
      COMMENT = 'Number of calculation definitions',
    calcs.latest_version AS MAX(calc_version)
      COMMENT = 'Highest version number across calcs',
    accounts.account_count AS COUNT(account_code)
      COMMENT = 'Number of accounts in the COA'
  )

  COMMENT = 'FDF calc + COA vocabulary for the Admin Agent';
