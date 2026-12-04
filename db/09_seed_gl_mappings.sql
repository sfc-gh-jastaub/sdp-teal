-- ═══════════════════════════════════════════════════════════════════════
-- FDF v3 — GL → Plan Account Mappings Seed
-- ~90% mapped, ~10% unmapped (HRM accounts left for AI demo)
-- ═══════════════════════════════════════════════════════════════════════

USE DATABASE FDF_MSP;
USE SCHEMA FACTS;

INSERT INTO FDF_MSP.FACTS.MAP_GL_TO_PLAN
  (mapping_id, gl_account_code, plan_account_code, entity_filter, multiplier, mapping_source, ai_confidence)
VALUES
-- Revenue
('m-001', '4000', 'rev-gross',  'ALL',  1.0, 'MANUAL',       NULL),
('m-002', '4010', 'rev-gross',  'ALL',  1.0, 'MANUAL',       NULL),
('m-003', '4020', 'rev-gross',  'ALL',  1.0, 'MANUAL',       NULL),
('m-004', '4030', 'rev-gross',  'ALL',  1.0, 'MANUAL',       NULL),
('m-005', '4100', 'rev-ded',    'ALL', -1.0, 'MANUAL',       NULL),
('m-006', '4110', 'rev-ded',    'ALL', -1.0, 'MANUAL',       NULL),
('m-007', '4120', 'rev-ded',    'ALL', -1.0, 'MANUAL',       NULL),
-- COGS
('m-010', '5000', 'cogs-mat',   'ALL', -1.0, 'MANUAL',       NULL),
('m-011', '5010', 'cogs-mat',   'ALL', -1.0, 'MANUAL',       NULL),
('m-012', '5020', 'cogs-mat',   'ALL', -1.0, 'MANUAL',       NULL),
('m-013', '5100', 'cogs-lab',   'ALL', -1.0, 'MANUAL',       NULL),
('m-014', '5110', 'cogs-lab',   'ALL', -1.0, 'MANUAL',       NULL),
('m-015', '5200', 'cogs-oh',    'ALL', -1.0, 'MANUAL',       NULL),
('m-016', '5210', 'cogs-oh',    'ALL', -1.0, 'MANUAL',       NULL),
('m-017', '5220', 'cogs-oh',    'ALL', -1.0, 'MANUAL',       NULL),
-- Sales & Marketing
('m-020', '6000', 'opex-sm',    'ALL', -1.0, 'MANUAL',       NULL),
('m-021', '6010', 'opex-sm',    'ALL', -1.0, 'MANUAL',       NULL),
('m-022', '6020', 'opex-sm',    'ALL', -1.0, 'MANUAL',       NULL),
('m-023', '6100', 'opex-sm',    'ALL', -1.0, 'MANUAL',       NULL),
('m-024', '6110', 'opex-sm',    'ALL', -1.0, 'MANUAL',       NULL),
('m-025', '6120', 'opex-sm',    'ALL', -1.0, 'MANUAL',       NULL),
-- Product Development
('m-030', '6200', 'opex-rd',    'ALL', -1.0, 'MANUAL',       NULL),
('m-031', '6210', 'opex-rd',    'ALL', -1.0, 'MANUAL',       NULL),
-- G&A
('m-040', '6300', 'opex-ga',    'ALL', -1.0, 'MANUAL',       NULL),
('m-041', '6310', 'opex-ga',    'ALL', -1.0, 'MANUAL',       NULL),
('m-042', '6320', 'opex-ga',    'ALL', -1.0, 'MANUAL',       NULL),
('m-043', '6330', 'opex-ga',    'ALL', -1.0, 'MANUAL',       NULL),
('m-044', '6340', 'opex-ga',    'ALL', -1.0, 'MANUAL',       NULL),
-- D&A
('m-050', '7000', 'da',         'ALL', -1.0, 'MANUAL',       NULL),
('m-051', '7010', 'da',         'ALL', -1.0, 'MANUAL',       NULL),
('m-052', '7020', 'da',         'ALL', -1.0, 'MANUAL',       NULL),
-- Non-Operating
('m-060', '8000', 'nonop-ii',   'ALL',  1.0, 'MANUAL',       NULL),
('m-061', '8100', 'nonop-ie',   'ALL', -1.0, 'MANUAL',       NULL),
('m-062', '8110', 'nonop-ie',   'ALL', -1.0, 'MANUAL',       NULL),
('m-063', '8200', 'nonop-oth',  'ALL',  1.0, 'MANUAL',       NULL),
('m-064', '8300', 'nonop-oth',  'ALL',  1.0, 'MANUAL',       NULL),
-- Tax
('m-070', '9000', 'tax',        'ALL', -1.0, 'MANUAL',       NULL),
('m-071', '9010', 'tax',        'ALL', -1.0, 'MANUAL',       NULL),
-- Balance Sheet — Assets
('m-080', '1000', 'bs-cash',    'ALL',  1.0, 'MANUAL',       NULL),
('m-081', '1010', 'bs-cash',    'ALL',  1.0, 'MANUAL',       NULL),
('m-082', '1100', 'bs-ar',      'ALL',  1.0, 'MANUAL',       NULL),
('m-083', '1110', 'bs-ar',      'ALL',  1.0, 'MANUAL',       NULL),
('m-084', '1200', 'bs-inv',     'ALL',  1.0, 'MANUAL',       NULL),
('m-085', '1210', 'bs-inv',     'ALL',  1.0, 'MANUAL',       NULL),
('m-086', '1220', 'bs-inv',     'ALL',  1.0, 'MANUAL',       NULL),
('m-087', '1300', 'bs-prepaid', 'ALL',  1.0, 'MANUAL',       NULL),
('m-088', '2000', 'bs-ppe-gross','ALL', 1.0, 'MANUAL',       NULL),
('m-089', '2010', 'bs-ppe-gross','ALL', 1.0, 'MANUAL',       NULL),
('m-090', '2100', 'bs-accum-dep','ALL',-1.0, 'MANUAL',       NULL),
('m-091', '2200', 'bs-intangibles','ALL',1.0,'MANUAL',       NULL),
('m-092', '2210', 'bs-intangibles','ALL',1.0,'MANUAL',       NULL),
-- Balance Sheet — Liabilities & Equity
('m-100', '3000', 'bs-ap',      'ALL', -1.0, 'MANUAL',       NULL),
('m-101', '3100', 'bs-accrued', 'ALL', -1.0, 'MANUAL',       NULL),
('m-102', '3200', 'bs-st-debt', 'ALL', -1.0, 'MANUAL',       NULL),
('m-103', '3300', 'bs-def-rev', 'ALL', -1.0, 'MANUAL',       NULL),
('m-104', '3500', 'bs-lt-debt', 'ALL', -1.0, 'MANUAL',       NULL),
('m-105', '3510', 'bs-lt-debt', 'ALL', -1.0, 'MANUAL',       NULL),
('m-106', '3600', 'bs-def-tax', 'ALL', -1.0, 'MANUAL',       NULL),
('m-107', '3700', 'bs-other-ncl','ALL',-1.0, 'MANUAL',       NULL),
('m-108', '4500', 'bs-share-cap','ALL', 1.0, 'MANUAL',       NULL),
('m-109', '4510', 'bs-retained','ALL',  1.0, 'MANUAL',       NULL),
('m-110', '4520', 'bs-oci',     'ALL',  1.0, 'MANUAL',       NULL),

-- AI SUGGESTED (HRM legacy — high confidence, pending confirmation)
('m-200', 'HRM-100', 'rev-gross',  'ALL',  1.0, 'AI_SUGGESTED', 0.92),
('m-201', 'HRM-200', 'cogs-mat',   'ALL', -1.0, 'AI_SUGGESTED', 0.88),
('m-202', 'HRM-300', 'opex-sm',    'ALL', -1.0, 'AI_SUGGESTED', 0.91),
('m-203', 'HRM-400', 'opex-ga',    'ALL', -1.0, 'AI_SUGGESTED', 0.85),
('m-204', 'HRM-500', 'da',         'ALL', -1.0, 'AI_SUGGESTED', 0.87);
-- HRM-BS1, HRM-BS2, HRM-BS3, MSP-STAT1, MSP-STAT2 remain UNMAPPED (for demo)

COMMIT;
