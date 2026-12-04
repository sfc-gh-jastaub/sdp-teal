-- ═══════════════════════════════════════════════════════════════
-- SDP v5.0 W2: Security Model — Security Tables
-- Run as FDF_MERIDIAN.APP.FDF_MERIDIAN_APP service role.
-- ═══════════════════════════════════════════════════════════════

-- ── DIM_ROLE: Role definitions ────────────────────────────────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.DIM_ROLE (
    role_id         VARCHAR(50) NOT NULL,
    role_name       VARCHAR(100) NOT NULL,
    description     VARCHAR(500),
    is_system_role  BOOLEAN DEFAULT FALSE,
    created_at      TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    CONSTRAINT pk_dim_role PRIMARY KEY (role_id)
);

INSERT INTO FDF_MERIDIAN.FACTS.DIM_ROLE (role_id, role_name, description, is_system_role)
SELECT column1, column2, column3, column4
FROM VALUES
    ('ADMIN',    'Administrator',  'Full system access, can configure security and manage users', TRUE),
    ('PLANNER',  'Planner',        'Can edit plan data within assigned scope', TRUE),
    ('APPROVER', 'Approver',       'Can approve/reject submissions within assigned scope', TRUE),
    ('VIEWER',   'Viewer',         'Read-only access to assigned scope', TRUE),
    ('AUDITOR',  'Auditor',        'Read-only access to all data + audit logs', TRUE)
WHERE NOT EXISTS (
    SELECT 1 FROM FDF_MERIDIAN.FACTS.DIM_ROLE r WHERE r.role_id = column1
);

-- ── DIM_PERMISSION: Granular capabilities ─────────────────────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.DIM_PERMISSION (
    permission_id   VARCHAR(50) NOT NULL,
    permission_name VARCHAR(100),
    category        VARCHAR(50),
    description     VARCHAR(500),
    CONSTRAINT pk_dim_permission PRIMARY KEY (permission_id)
);

INSERT INTO FDF_MERIDIAN.FACTS.DIM_PERMISSION (permission_id, permission_name, category, description)
SELECT column1, column2, column3, column4
FROM VALUES
    ('DATA_READ',           'Read Plan Data',           'DATA',     'View planning data within scope'),
    ('DATA_WRITE',          'Write Plan Data',          'DATA',     'Edit planning cells within scope'),
    ('DATA_IMPORT',         'Import Data',              'DATA',     'Upload actuals, seed data, FX rates'),
    ('DATA_EXPORT',         'Export Data',              'DATA',     'Download data as CSV/Excel'),
    ('WORKFLOW_SUBMIT',     'Submit for Approval',      'WORKFLOW', 'Submit a plan version for review'),
    ('WORKFLOW_APPROVE',    'Approve Submissions',      'WORKFLOW', 'Approve or reject submitted plans'),
    ('WORKFLOW_UNLOCK',     'Unlock Approved Versions', 'WORKFLOW', 'Re-open locked versions for editing'),
    ('WORKFLOW_DELEGATE',   'Delegate Approval',        'WORKFLOW', 'Delegate approval authority to another user'),
    ('ADMIN_USERS',         'Manage Users',             'ADMIN',    'Add/remove users, assign roles'),
    ('ADMIN_SECURITY',      'Manage Security',          'ADMIN',    'Configure RLS rules, dimension security'),
    ('ADMIN_CONFIG',        'Manage Configuration',     'ADMIN',    'Modify IndustryConfig, dimensions, formulas'),
    ('ADMIN_PERIOD_LOCK',   'Lock/Unlock Periods',      'ADMIN',    'Close and open planning periods'),
    ('REPORT_VIEW',         'View Reports',             'REPORT',   'Access analytical reports'),
    ('REPORT_SNAPSHOT',     'Create Report Snapshots',  'REPORT',   'Save point-in-time report snapshots'),
    ('AI_VIEW',             'View AI Suggestions',      'AI',       'See AI-generated proposals'),
    ('AI_ACCEPT',           'Accept AI Suggestions',    'AI',       'Accept AI proposals into the plan'),
    ('AI_CONFIGURE',        'Configure AI Models',      'AI',       'Modify AI model parameters and training')
WHERE NOT EXISTS (
    SELECT 1 FROM FDF_MERIDIAN.FACTS.DIM_PERMISSION p WHERE p.permission_id = column1
);

-- ── FACT_ROLE_PERMISSION: Role → Permission mapping ───────────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.FACT_ROLE_PERMISSION (
    role_id         VARCHAR(50) NOT NULL,
    permission_id   VARCHAR(50) NOT NULL,
    CONSTRAINT pk_role_permission PRIMARY KEY (role_id, permission_id)
);

-- Seed default role→permission mappings
-- ADMIN: all permissions
INSERT INTO FDF_MERIDIAN.FACTS.FACT_ROLE_PERMISSION (role_id, permission_id)
SELECT 'ADMIN', permission_id FROM FDF_MERIDIAN.FACTS.DIM_PERMISSION
WHERE NOT EXISTS (
    SELECT 1 FROM FDF_MERIDIAN.FACTS.FACT_ROLE_PERMISSION rp
    WHERE rp.role_id = 'ADMIN' AND rp.permission_id = FDF_MERIDIAN.FACTS.DIM_PERMISSION.permission_id
);

-- PLANNER: data read/write, workflow submit, reports, AI view/accept
INSERT INTO FDF_MERIDIAN.FACTS.FACT_ROLE_PERMISSION (role_id, permission_id)
SELECT 'PLANNER', column1
FROM VALUES ('DATA_READ'), ('DATA_WRITE'), ('DATA_EXPORT'), ('WORKFLOW_SUBMIT'),
            ('REPORT_VIEW'), ('AI_VIEW'), ('AI_ACCEPT')
WHERE NOT EXISTS (
    SELECT 1 FROM FDF_MERIDIAN.FACTS.FACT_ROLE_PERMISSION rp
    WHERE rp.role_id = 'PLANNER' AND rp.permission_id = column1
);

-- APPROVER: data read, workflow approve/unlock/delegate, reports
INSERT INTO FDF_MERIDIAN.FACTS.FACT_ROLE_PERMISSION (role_id, permission_id)
SELECT 'APPROVER', column1
FROM VALUES ('DATA_READ'), ('DATA_EXPORT'), ('WORKFLOW_APPROVE'), ('WORKFLOW_UNLOCK'),
            ('WORKFLOW_DELEGATE'), ('REPORT_VIEW'), ('REPORT_SNAPSHOT'), ('AI_VIEW')
WHERE NOT EXISTS (
    SELECT 1 FROM FDF_MERIDIAN.FACTS.FACT_ROLE_PERMISSION rp
    WHERE rp.role_id = 'APPROVER' AND rp.permission_id = column1
);

-- VIEWER: data read, reports
INSERT INTO FDF_MERIDIAN.FACTS.FACT_ROLE_PERMISSION (role_id, permission_id)
SELECT 'VIEWER', column1
FROM VALUES ('DATA_READ'), ('DATA_EXPORT'), ('REPORT_VIEW')
WHERE NOT EXISTS (
    SELECT 1 FROM FDF_MERIDIAN.FACTS.FACT_ROLE_PERMISSION rp
    WHERE rp.role_id = 'VIEWER' AND rp.permission_id = column1
);

-- AUDITOR: data read, all reports, audit access (same as viewer + snapshot)
INSERT INTO FDF_MERIDIAN.FACTS.FACT_ROLE_PERMISSION (role_id, permission_id)
SELECT 'AUDITOR', column1
FROM VALUES ('DATA_READ'), ('DATA_EXPORT'), ('REPORT_VIEW'), ('REPORT_SNAPSHOT'), ('AI_VIEW')
WHERE NOT EXISTS (
    SELECT 1 FROM FDF_MERIDIAN.FACTS.FACT_ROLE_PERMISSION rp
    WHERE rp.role_id = 'AUDITOR' AND rp.permission_id = column1
);

-- ── DIM_USER: User registry ──────────────────────────────────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.DIM_USER (
    user_id         VARCHAR(50) NOT NULL,
    display_name    VARCHAR(200),
    email           VARCHAR(200),
    role_id         VARCHAR(50),
    is_active       BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    last_login_at   TIMESTAMP_NTZ,
    CONSTRAINT pk_dim_user PRIMARY KEY (user_id)
);

-- ── FACT_USER_ENTITY_ACCESS: Entity-level security ────────────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.FACT_USER_ENTITY_ACCESS (
    user_id         VARCHAR(50) NOT NULL,
    entity_id       VARCHAR(50) NOT NULL,
    access_level    VARCHAR(10) NOT NULL,
    granted_by      VARCHAR(50),
    granted_at      TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    CONSTRAINT pk_user_entity_access PRIMARY KEY (user_id, entity_id)
);

-- ── FACT_USER_DIMENSION_ACCESS: Dimension member visibility ───
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.FACT_USER_DIMENSION_ACCESS (
    user_id         VARCHAR(50) NOT NULL,
    dimension_key   VARCHAR(50) NOT NULL,
    member_value    VARCHAR(200) NOT NULL,
    access_level    VARCHAR(10) NOT NULL,
    CONSTRAINT pk_user_dim_access PRIMARY KEY (user_id, dimension_key, member_value)
);

-- ── FACT_USER_MODULE_ACCESS: Module-level access ──────────────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.FACT_USER_MODULE_ACCESS (
    user_id         VARCHAR(50) NOT NULL,
    module_id       VARCHAR(50) NOT NULL,
    access_level    VARCHAR(10) NOT NULL,
    CONSTRAINT pk_user_module_access PRIMARY KEY (user_id, module_id)
);

-- ── FACT_PERIOD_LOCK: Period lock control ─────────────────────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.FACT_PERIOD_LOCK (
    period_key      VARCHAR(7) NOT NULL,
    version_id      VARCHAR(50) NOT NULL,
    is_locked       BOOLEAN DEFAULT FALSE,
    locked_by       VARCHAR(50),
    locked_at       TIMESTAMP_NTZ,
    lock_reason     VARCHAR(500),
    CONSTRAINT pk_period_lock PRIMARY KEY (period_key, version_id)
);

-- ── FACT_ENTITY_LOCK: Entity lock control (per version) ──────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.FACT_ENTITY_LOCK (
    entity_id       VARCHAR(50) NOT NULL,
    version_id      VARCHAR(50) NOT NULL,
    is_locked       BOOLEAN DEFAULT FALSE,
    locked_by       VARCHAR(50),
    locked_at       TIMESTAMP_NTZ,
    lock_reason     VARCHAR(500),
    CONSTRAINT pk_entity_lock PRIMARY KEY (entity_id, version_id)
);

-- ── FACT_APPROVAL_DELEGATION: OOO delegation rules ────────────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.FACT_APPROVAL_DELEGATION (
    delegation_id   VARCHAR(50) NOT NULL,
    delegator_id    VARCHAR(50) NOT NULL,
    delegate_id     VARCHAR(50) NOT NULL,
    scope_type      VARCHAR(20),
    scope_value     VARCHAR(50),
    start_date      DATE NOT NULL,
    end_date        DATE NOT NULL,
    reason          VARCHAR(500),
    is_active       BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    CONSTRAINT pk_approval_delegation PRIMARY KEY (delegation_id)
);

-- ── DIM_APPROVAL_THRESHOLD: Dual-approval thresholds ──────────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.DIM_APPROVAL_THRESHOLD (
    threshold_id    VARCHAR(50) NOT NULL,
    entity_id       VARCHAR(50),
    module_id       VARCHAR(50),
    metric          VARCHAR(50) NOT NULL,
    threshold_value NUMBER(18,2) NOT NULL,
    requires_dual   BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    CONSTRAINT pk_approval_threshold PRIMARY KEY (threshold_id)
);

-- ── SECURITY_AUDIT_LOG: Append-only, immutable audit trail ────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.SECURITY_AUDIT_LOG (
    log_id          VARCHAR(50) NOT NULL,
    timestamp_utc   TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    user_id         VARCHAR(50),
    action          VARCHAR(50),
    target_type     VARCHAR(50),
    target_id       VARCHAR(200),
    old_value       VARIANT,
    new_value       VARIANT,
    ip_address      VARCHAR(45),
    session_id      VARCHAR(100),
    CONSTRAINT pk_security_audit_log PRIMARY KEY (log_id)
);
