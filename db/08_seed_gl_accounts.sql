-- ═══════════════════════════════════════════════════════════════════════
-- FDF v3 — GL Accounts Seed (SAP S/4HANA style, CPG/Spirits)
-- Meridian Spirits Company · FDF_MSP database
-- 60 GL accounts: ~50 mapped + 10 unmapped (for AI auto-mapping demo)
-- ═══════════════════════════════════════════════════════════════════════

USE DATABASE FDF_MSP;
USE SCHEMA FACTS;

INSERT INTO FDF_MSP.FACTS.DIM_GL_ACCOUNT (gl_account_code, gl_account_name, gl_account_group, gl_account_type, source_system) VALUES
-- ── P&L — Revenue ──────────────────────────────────────────────────────
('4000', 'Net Sales - Premium Spirits',            'Revenue',  'P&L', 'SAP S/4HANA'),
('4010', 'Net Sales - Mainstream Spirits',         'Revenue',  'P&L', 'SAP S/4HANA'),
('4020', 'Net Sales - Beer & RTD',                 'Revenue',  'P&L', 'SAP S/4HANA'),
('4030', 'Net Sales - Non-Alcoholic',              'Revenue',  'P&L', 'SAP S/4HANA'),
('4100', 'Revenue Deductions - Trade Discounts',   'Revenue',  'P&L', 'SAP S/4HANA'),
('4110', 'Revenue Deductions - Returns',           'Revenue',  'P&L', 'SAP S/4HANA'),
('4120', 'Revenue Deductions - Volume Rebates',    'Revenue',  'P&L', 'SAP S/4HANA'),
-- ── P&L — COGS ─────────────────────────────────────────────────────────
('5000', 'COGS - Direct Materials (Grain/Agave)',  'COGS',     'P&L', 'SAP S/4HANA'),
('5010', 'COGS - Direct Materials (Glass/Pkg)',    'COGS',     'P&L', 'SAP S/4HANA'),
('5020', 'COGS - Direct Materials (Labels)',       'COGS',     'P&L', 'SAP S/4HANA'),
('5100', 'COGS - Direct Labor (Distillery)',       'COGS',     'P&L', 'SAP S/4HANA'),
('5110', 'COGS - Direct Labor (Bottling)',         'COGS',     'P&L', 'SAP S/4HANA'),
('5200', 'COGS - Overhead (Distillery Ops)',       'COGS',     'P&L', 'SAP S/4HANA'),
('5210', 'COGS - Overhead (Energy & Utilities)',   'COGS',     'P&L', 'SAP S/4HANA'),
('5220', 'COGS - Overhead (Quality Control)',      'COGS',     'P&L', 'SAP S/4HANA'),
-- ── P&L — Sales & Marketing ────────────────────────────────────────────
('6000', 'Sales - Commercial Team Payroll',        'Sales & Marketing', 'P&L', 'SAP S/4HANA'),
('6010', 'Sales - Route-to-Market Costs',          'Sales & Marketing', 'P&L', 'SAP S/4HANA'),
('6020', 'Sales - Travel & Entertainment',         'Sales & Marketing', 'P&L', 'SAP S/4HANA'),
('6100', 'Marketing - Above-the-Line (ATL)',       'Sales & Marketing', 'P&L', 'SAP S/4HANA'),
('6110', 'Marketing - Trade Promotions',           'Sales & Marketing', 'P&L', 'SAP S/4HANA'),
('6120', 'Marketing - Digital & Sponsorships',     'Sales & Marketing', 'P&L', 'SAP S/4HANA'),
-- ── P&L — Product Development ──────────────────────────────────────────
('6200', 'R&D - New Product Development',          'Product Development','P&L', 'SAP S/4HANA'),
('6210', 'R&D - Innovation Centre Costs',          'Product Development','P&L', 'SAP S/4HANA'),
-- ── P&L — G&A ──────────────────────────────────────────────────────────
('6300', 'G&A - Corporate Head Office',            'G&A',      'P&L', 'SAP S/4HANA'),
('6310', 'G&A - Finance & Accounting',             'G&A',      'P&L', 'SAP S/4HANA'),
('6320', 'G&A - Legal & Compliance',               'G&A',      'P&L', 'SAP S/4HANA'),
('6330', 'G&A - IT & Infrastructure',              'G&A',      'P&L', 'SAP S/4HANA'),
('6340', 'G&A - HR & Talent',                      'G&A',      'P&L', 'SAP S/4HANA'),
-- ── P&L — D&A ──────────────────────────────────────────────────────────
('7000', 'D&A - Distillery & Production Assets',   'D&A',      'P&L', 'SAP S/4HANA'),
('7010', 'D&A - Intangible Assets (Brands)',        'D&A',      'P&L', 'SAP S/4HANA'),
('7020', 'D&A - Right-of-Use (Leases)',             'D&A',      'P&L', 'SAP S/4HANA'),
-- ── P&L — Non-Operating ────────────────────────────────────────────────
('8000', 'Interest Income - Treasury',              'Non-Operating','P&L','SAP S/4HANA'),
('8100', 'Interest Expense - Bank Facilities',      'Non-Operating','P&L','SAP S/4HANA'),
('8110', 'Interest Expense - Bonds',                'Non-Operating','P&L','SAP S/4HANA'),
('8200', 'FX Gains / (Losses)',                     'Non-Operating','P&L','SAP S/4HANA'),
('8300', 'Other Income / (Expense)',                'Non-Operating','P&L','SAP S/4HANA'),
('9000', 'Income Tax - Current',                    'Tax',      'P&L', 'SAP S/4HANA'),
('9010', 'Income Tax - Deferred',                   'Tax',      'P&L', 'SAP S/4HANA'),
-- ── Balance Sheet ──────────────────────────────────────────────────────
('1000', 'Cash - Bank Current Accounts',            'Current Assets','Balance Sheet','SAP S/4HANA'),
('1010', 'Cash - Short-Term Deposits',              'Current Assets','Balance Sheet','SAP S/4HANA'),
('1100', 'Accounts Receivable - Trade',             'Current Assets','Balance Sheet','SAP S/4HANA'),
('1110', 'Accounts Receivable - Intercompany',      'Current Assets','Balance Sheet','SAP S/4HANA'),
('1200', 'Inventory - Raw Materials',               'Current Assets','Balance Sheet','SAP S/4HANA'),
('1210', 'Inventory - Work-in-Progress (Maturing)', 'Current Assets','Balance Sheet','SAP S/4HANA'),
('1220', 'Inventory - Finished Goods',              'Current Assets','Balance Sheet','SAP S/4HANA'),
('1300', 'Prepaid Expenses',                        'Current Assets','Balance Sheet','SAP S/4HANA'),
('2000', 'PP&E - Distilleries (Gross)',             'Non-Current Assets','Balance Sheet','SAP S/4HANA'),
('2010', 'PP&E - Bottling Plants (Gross)',          'Non-Current Assets','Balance Sheet','SAP S/4HANA'),
('2100', 'Accumulated Depreciation',               'Non-Current Assets','Balance Sheet','SAP S/4HANA'),
('2200', 'Goodwill',                               'Non-Current Assets','Balance Sheet','SAP S/4HANA'),
('2210', 'Brand Intangibles',                      'Non-Current Assets','Balance Sheet','SAP S/4HANA'),
('3000', 'Accounts Payable - Trade',               'Current Liabilities','Balance Sheet','SAP S/4HANA'),
('3100', 'Accrued Liabilities',                    'Current Liabilities','Balance Sheet','SAP S/4HANA'),
('3200', 'Short-Term Debt (RCF Draw)',              'Current Liabilities','Balance Sheet','SAP S/4HANA'),
('3300', 'Deferred Revenue',                       'Current Liabilities','Balance Sheet','SAP S/4HANA'),
('3500', 'Long-Term Bonds (Eurobonds)',             'Non-Current Liabilities','Balance Sheet','SAP S/4HANA'),
('3510', 'Long-Term Bank Loans',                   'Non-Current Liabilities','Balance Sheet','SAP S/4HANA'),
('3600', 'Deferred Tax Liability',                 'Non-Current Liabilities','Balance Sheet','SAP S/4HANA'),
('3700', 'Post-Retirement Benefit Obligations',    'Non-Current Liabilities','Balance Sheet','SAP S/4HANA'),
('4500', 'Share Capital',                          'Equity','Balance Sheet','SAP S/4HANA'),
('4510', 'Retained Earnings',                      'Equity','Balance Sheet','SAP S/4HANA'),
('4520', 'AOCI - Foreign Currency Translation',    'Equity','Balance Sheet','SAP S/4HANA'),

-- ── UNMAPPED ACCOUNTS (Heritage Rum acquisition — for AI demo) ─────────
('HRM-100', 'HRM Net Sales - Caribbean Market',   'Revenue',  'P&L', 'SAP S/4HANA'),
('HRM-200', 'HRM COGS - Sugarcane Procurement',   'COGS',     'P&L', 'SAP S/4HANA'),
('HRM-300', 'HRM Marketing - Export Promotions',  'Sales & Marketing','P&L','SAP S/4HANA'),
('HRM-400', 'HRM G&A - Caribbean Operations',     'G&A',      'P&L', 'SAP S/4HANA'),
('HRM-500', 'HRM Depreciation - Distillery Plant','D&A',      'P&L', 'SAP S/4HANA'),
('HRM-BS1', 'HRM Rum Maturing Inventory',          'Current Assets','Balance Sheet','SAP S/4HANA'),
('HRM-BS2', 'HRM Distillery PP&E',                'Non-Current Assets','Balance Sheet','SAP S/4HANA'),
('HRM-BS3', 'HRM Acquisition Goodwill',           'Non-Current Assets','Balance Sheet','SAP S/4HANA'),
('MSP-STAT1','Statistical - Headcount FTEs',      'Statistical','Statistical','SAP S/4HANA'),
('MSP-STAT2','Statistical - Cases Sold (000s)',   'Statistical','Statistical','SAP S/4HANA');

COMMIT;
