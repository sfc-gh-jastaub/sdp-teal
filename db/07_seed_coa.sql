-- ═══════════════════════════════════════════════════════════════════════
-- FDF v3 — Planning Chart of Accounts Seed (CPG/Spirits industry)
-- Meridian Spirits Company · FDF_MSP database
-- ═══════════════════════════════════════════════════════════════════════

USE DATABASE FDF_MSP;
USE SCHEMA FACTS;

INSERT INTO FDF_MSP.FACTS.DIM_ACCOUNT (account_code, account_name, account_type, statement_section, parent_account_code, is_leaf, sign_convention, sort_order) VALUES
-- ── INCOME STATEMENT ─────────────────────────────────────────────────────
('rev',         'Net Revenue',                    'IS', 'Revenue',          NULL,      FALSE, 1,  10),
('rev-gross',   'Gross Revenue',                  'IS', 'Revenue',          'rev',     TRUE,  1,  11),
('rev-ded',     'Revenue Deductions',             'IS', 'Revenue',          'rev',     TRUE, -1,  12),
('cogs',        'Cost of Goods Sold',             'IS', 'COGS',             NULL,      FALSE,-1,  20),
('cogs-mat',    'Direct Materials',               'IS', 'COGS',             'cogs',    TRUE, -1,  21),
('cogs-lab',    'Direct Labor',                   'IS', 'COGS',             'cogs',    TRUE, -1,  22),
('cogs-oh',     'Manufacturing Overhead',         'IS', 'COGS',             'cogs',    TRUE, -1,  23),
('gp',          'Gross Profit',                   'IS', 'Gross Profit',     NULL,      FALSE, 1,  30),
('opex-excl',   'OpEx (excl. D&A)',               'IS', 'Operating Expenses',NULL,     FALSE,-1,  40),
('opex-sm',     'Sales & Marketing',              'IS', 'Operating Expenses','opex-excl',TRUE,-1, 41),
('opex-rd',     'Product Development',            'IS', 'Operating Expenses','opex-excl',TRUE,-1, 42),
('opex-ga',     'General & Administrative',       'IS', 'Operating Expenses','opex-excl',TRUE,-1, 43),
-- ── CPG Cost Center OpEx (Planning decomposition — INDUSTRY_CPG.md §4) ──
('opex-cc-total','Total OpEx (Cost Centers)',      'IS', 'OpEx Cost Centers', NULL,      FALSE,-1, 44),
('opex-store-ops','Store Operations (4100–4300)',  'IS', 'OpEx Cost Centers', 'opex-cc-total',TRUE,-1, 45),
('opex-logistics','Logistics & Supply Chain (4400)','IS','OpEx Cost Centers', 'opex-cc-total',TRUE,-1, 46),
('opex-marketing','Marketing & Promotions (4500–4700)','IS','OpEx Cost Centers','opex-cc-total',TRUE,-1, 47),
('opex-ga-hq',  'G&A — Head Office (4800)',       'IS', 'OpEx Cost Centers', 'opex-cc-total',TRUE,-1, 48),
('opex-it',     'IT & Digital (4900)',             'IS', 'OpEx Cost Centers', 'opex-cc-total',TRUE,-1, 49),
('ebitda',      'EBITDA',                         'IS', 'EBITDA',           NULL,      FALSE, 1,  50),
('da',          'Depreciation & Amortization',    'IS', 'D&A',              NULL,      TRUE, -1,  60),
('ebit',        'EBIT (Operating Income)',        'IS', 'EBIT',             NULL,      FALSE, 1,  70),
('nonop',       'Non-Operating Items',            'IS', 'Non-Operating',    NULL,      FALSE, 1,  80),
('nonop-ii',    'Interest Income',                'IS', 'Non-Operating',    'nonop',   TRUE,  1,  81),
('nonop-ie',    'Interest Expense',               'IS', 'Non-Operating',    'nonop',   TRUE, -1,  82),
('nonop-oth',   'Other Income / (Expense)',       'IS', 'Non-Operating',    'nonop',   TRUE,  1,  83),
('ebt',         'EBT (Pre-tax Income)',           'IS', 'EBT',              NULL,      FALSE, 1,  90),
('tax',         'Income Tax Expense',             'IS', 'Tax',              NULL,      TRUE, -1,  91),
('ni',          'Net Income',                     'IS', 'Net Income',       NULL,      FALSE, 1,  99),

-- ── BALANCE SHEET — ASSETS ───────────────────────────────────────────────
('bs-assets',   'Total Assets',                   'BS', 'Assets',           NULL,      FALSE, 1, 200),
('bs-ca',       'Current Assets',                 'BS', 'Assets',           'bs-assets',FALSE,1, 210),
('bs-cash',     'Cash & Equivalents',             'BS', 'Assets',           'bs-ca',   TRUE,  1, 211),
('bs-ar',       'Accounts Receivable',            'BS', 'Assets',           'bs-ca',   TRUE,  1, 212),
('bs-inv',      'Inventory',                      'BS', 'Assets',           'bs-ca',   TRUE,  1, 213),
('bs-prepaid',  'Prepaid & Other Current',        'BS', 'Assets',           'bs-ca',   TRUE,  1, 214),
('bs-nca',      'Non-Current Assets',             'BS', 'Assets',           'bs-assets',FALSE,1, 220),
('bs-ppe-gross','PP&E (Gross)',                   'BS', 'Assets',           'bs-nca',  TRUE,  1, 221),
('bs-accum-dep','Accumulated Depreciation',       'BS', 'Assets',           'bs-nca',  TRUE, -1, 222),
('bs-ppe-net',  'PP&E (Net)',                     'BS', 'Assets',           'bs-nca',  FALSE, 1, 223),
('bs-intangibles','Intangibles & Goodwill',       'BS', 'Assets',           'bs-nca',  TRUE,  1, 224),
('bs-other-nca','Other Non-Current Assets',       'BS', 'Assets',           'bs-nca',  TRUE,  1, 225),

-- ── BALANCE SHEET — LIABILITIES & EQUITY ────────────────────────────────
('bs-liab-eq',  'Total Liabilities & Equity',    'BS', 'Liabilities & Equity',NULL,   FALSE, 1, 300),
('bs-cl',       'Current Liabilities',           'BS', 'Liabilities & Equity','bs-liab-eq',FALSE,1,310),
('bs-ap',       'Accounts Payable',              'BS', 'Liabilities & Equity','bs-cl', TRUE, -1, 311),
('bs-accrued',  'Accrued Expenses',              'BS', 'Liabilities & Equity','bs-cl', TRUE, -1, 312),
('bs-st-debt',  'Short-Term Debt',               'BS', 'Liabilities & Equity','bs-cl', TRUE, -1, 313),
('bs-def-rev',  'Deferred Revenue',              'BS', 'Liabilities & Equity','bs-cl', TRUE, -1, 314),
('bs-ncl',      'Non-Current Liabilities',       'BS', 'Liabilities & Equity','bs-liab-eq',FALSE,1,320),
('bs-lt-debt',  'Long-Term Debt',                'BS', 'Liabilities & Equity','bs-ncl',TRUE, -1, 321),
('bs-def-tax',  'Deferred Tax Liabilities',      'BS', 'Liabilities & Equity','bs-ncl',TRUE, -1, 322),
('bs-other-ncl','Other Non-Current Liabilities', 'BS', 'Liabilities & Equity','bs-ncl',TRUE, -1, 323),
('bs-equity',   'Equity',                        'BS', 'Liabilities & Equity','bs-liab-eq',FALSE,1,330),
('bs-share-cap','Share Capital',                 'BS', 'Liabilities & Equity','bs-equity',TRUE,1,331),
('bs-retained', 'Retained Earnings',             'BS', 'Liabilities & Equity','bs-equity',TRUE,1,332),
('bs-oci',      'Other Comprehensive Income',    'BS', 'Liabilities & Equity','bs-equity',TRUE,1,333),

-- ── CASH FLOW ───────────────────────────────────────────────────────────
('cfo',         'Cash from Operations',           'CF', 'Operating Activities',NULL,  FALSE, 1, 400),
('cf-ni',       'Net Income',                     'CF', 'Operating Activities','cfo', TRUE,  1, 401),
('cf-da',       'D&A (add-back)',                 'CF', 'Operating Activities','cfo', TRUE,  1, 402),
('cf-dar',      'Change in Accounts Receivable',  'CF', 'Operating Activities','cfo', TRUE, -1, 403),
('cf-dinv',     'Change in Inventory',            'CF', 'Operating Activities','cfo', TRUE, -1, 404),
('cf-dap',      'Change in Accounts Payable',     'CF', 'Operating Activities','cfo', TRUE,  1, 405),
('cf-dwc',      'Change in Other Working Capital','CF', 'Operating Activities','cfo', TRUE, -1, 406),
('cfi',         'Cash from Investing',            'CF', 'Investing Activities',NULL,  FALSE, 1, 410),
('cf-capex',    'Capital Expenditures',           'CF', 'Investing Activities','cfi', TRUE, -1, 411),
('cf-disposals','Proceeds from Asset Disposals',  'CF', 'Investing Activities','cfi', TRUE,  1, 412),
('cf-acq',      'Acquisitions / Investments',     'CF', 'Investing Activities','cfi', TRUE, -1, 413),
('cff',         'Cash from Financing',            'CF', 'Financing Activities',NULL,  FALSE, 1, 420),
('cf-debt',     'Debt Issuance / (Repayment)',    'CF', 'Financing Activities','cff', TRUE,  1, 421),
('cf-equity',   'Equity Issuance / (Buybacks)',   'CF', 'Financing Activities','cff', TRUE,  1, 422),
('cf-div',      'Dividends Paid',                 'CF', 'Financing Activities','cff', TRUE, -1, 423),
('cf-net',      'Net Change in Cash',             'CF', 'Net Change',       NULL,     FALSE, 1, 430),
('cf-beg-cash', 'Beginning Cash',                 'CF', 'Net Change',       'cf-net', TRUE,  1, 431),
('cf-end-cash', 'Ending Cash',                    'CF', 'Net Change',       'cf-net', FALSE, 1, 432),
('fcf',         'Free Cash Flow',                 'CF', 'FCF',              NULL,     FALSE, 1, 440);

COMMIT;
