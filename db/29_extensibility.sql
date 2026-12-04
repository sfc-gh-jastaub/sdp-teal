-- ═══════════════════════════════════════════════════════════════
-- SDP v5.0 W4: Extensibility Layer — Schema
-- Run as FDF_MERIDIAN.APP.FDF_MERIDIAN_APP service role.
-- ═══════════════════════════════════════════════════════════════

-- ── DIM_DIMENSION_MEMBER: Runtime-managed dimension members ───
-- Enables add/remove/rename/reorder without re-running configurator.
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.DIM_DIMENSION_MEMBER (
    dimension_key   VARCHAR(50) NOT NULL,
    member_id       VARCHAR(100) NOT NULL,
    display_name    VARCHAR(200) NOT NULL,
    sort_order      INT DEFAULT 0,
    is_active       BOOLEAN DEFAULT TRUE,
    parent_member_id VARCHAR(100),
    created_at      TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    created_by      VARCHAR(100),
    CONSTRAINT pk_dim_member PRIMARY KEY (dimension_key, member_id)
);

ALTER TABLE FDF_MERIDIAN.FACTS.DIM_DIMENSION_MEMBER
    CLUSTER BY (dimension_key, is_active);

-- ── DIM_CUSTOM_MODULE: User-created planning pages ────────────
-- Layout stored as JSON; rendered at runtime via component registry.
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.DIM_CUSTOM_MODULE (
    module_id               VARCHAR(50) NOT NULL,
    module_name             VARCHAR(200),
    description             VARCHAR(500),
    icon                    VARCHAR(50),
    nav_order               INT,
    layout_json             VARIANT,
    required_permission     VARCHAR(50),
    ai_agent_id             VARCHAR(50),
    is_active               BOOLEAN DEFAULT TRUE,
    created_by              VARCHAR(100),
    created_at              TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    updated_at              TIMESTAMP_NTZ,
    CONSTRAINT pk_custom_module PRIMARY KEY (module_id)
);

-- ── FACT_CONFIG_VERSION: IndustryConfig versioning ────────────
-- Every config change creates a version; supports rollback.
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.FACT_CONFIG_VERSION (
    config_version_id   VARCHAR(50) NOT NULL,
    version_number      INT NOT NULL,
    config_json         VARIANT NOT NULL,
    change_summary      VARCHAR(1000),
    changed_by          VARCHAR(100),
    changed_at          TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    is_current          BOOLEAN DEFAULT FALSE,
    parent_version_id   VARCHAR(50),
    change_type         VARCHAR(50),
    CONSTRAINT pk_config_version PRIMARY KEY (config_version_id)
);

-- ── DIM_PLUGIN: Installed plugin registry ─────────────────────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.DIM_PLUGIN (
    plugin_id           VARCHAR(50) NOT NULL,
    plugin_name         VARCHAR(200) NOT NULL,
    version             VARCHAR(50),
    author              VARCHAR(200),
    description         VARCHAR(500),
    provides_json       VARIANT,
    is_active           BOOLEAN DEFAULT TRUE,
    installed_by        VARCHAR(100),
    installed_at        TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    CONSTRAINT pk_plugin PRIMARY KEY (plugin_id)
);
