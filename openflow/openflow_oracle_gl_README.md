# OpenFlow Template: Oracle GL → Snowflake

## Overview
Loads Oracle EBS R12 or Fusion Cloud GL journal entries into Snowflake via JDBC. SDP mapping template (`db/mappings/mapping_oracle_gl.sql`) transforms raw data to SDP staging format.

## Prerequisites
- OpenFlow or NiFi 1.20+ with Oracle JDBC driver (ojdbc11.jar)
- Oracle read-only service account with SELECT on GL_JE_HEADERS, GL_JE_LINES, GL_CODE_COMBINATIONS
- Snowflake target database `ORACLE_RAW.GL`

## Configuration
| Parameter | Example |
|---|---|
| `oracle.jdbc.url` | `jdbc:oracle:thin:@//dbhost:1521/ORCL` |
| `oracle.username` | `SDP_READONLY` |
| `oracle.ledger.id` | `1` (primary ledger) |
| `snowflake.database` | `ORACLE_RAW` |
| `schedule.cron` | `0 0 */4 * * ?` (every 4 hours) |

## Incremental Strategy
- Bookmark: `GL_JE_HEADERS.CREATION_DATE`
- First run: full load of posted journals
- Subsequent: `WHERE CREATION_DATE >= watermark`

## Monitoring
- Expected: 5K-50K journal lines per day
- SLA: GL data in SDP within 6 hours of Oracle posting
- Alert: zero rows for 2 consecutive runs
