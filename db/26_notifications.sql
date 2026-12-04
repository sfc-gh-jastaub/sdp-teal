-- ═══════════════════════════════════════════════════════════════
-- SDP v5.0 W6: Notifications + Planning Calendar
-- Run as FDF_MERIDIAN.APP.FDF_MERIDIAN_APP service role.
-- ═══════════════════════════════════════════════════════════════

-- ── FACT_NOTIFICATION: In-app + multi-channel notifications ───
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.FACT_NOTIFICATION (
    notification_id VARCHAR(50) NOT NULL,
    recipient_id    VARCHAR(50) NOT NULL,
    event_type      VARCHAR(50),
    title           VARCHAR(200),
    body            VARCHAR(2000),
    link            VARCHAR(500),
    channel         VARCHAR(20) DEFAULT 'IN_APP',
    is_read         BOOLEAN DEFAULT FALSE,
    created_at      TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
    read_at         TIMESTAMP_NTZ,
    CONSTRAINT pk_notification PRIMARY KEY (notification_id)
);

ALTER TABLE FDF_MERIDIAN.FACTS.FACT_NOTIFICATION
    CLUSTER BY (recipient_id, is_read, created_at);

-- ── DIM_PLANNING_CALENDAR: Planning cycle timeline ────────────
CREATE TABLE IF NOT EXISTS FDF_MERIDIAN.FACTS.DIM_PLANNING_CALENDAR (
    event_id            VARCHAR(50) NOT NULL,
    cycle_id            VARCHAR(50) NOT NULL,
    event_type          VARCHAR(50),
    event_name          VARCHAR(200),
    start_date          DATE NOT NULL,
    end_date            DATE,
    entity_id           VARCHAR(50),
    module_id           VARCHAR(50),
    responsible_role    VARCHAR(50),
    notification_days_before INT,
    is_auto_lock        BOOLEAN DEFAULT FALSE,
    color_hex           VARCHAR(7),
    CONSTRAINT pk_planning_calendar PRIMARY KEY (event_id)
);
