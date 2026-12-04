# OpenFlow Template: NetSuite GL → Snowflake

## Overview
Loads NetSuite GL transactions via SuiteAnalytics Connect (ODBC) into Snowflake. SDP mapping template (`db/mappings/mapping_netsuite_gl.sql`) transforms raw data.

## Prerequisites
- OpenFlow or NiFi with ODBC driver for NetSuite SuiteAnalytics Connect
- NetSuite role with SuiteAnalytics Connect access and GL read permissions
- Snowflake target `NETSUITE_RAW.ANALYTICS`

## Configuration
| Parameter | Example |
|---|---|
| `netsuite.account.id` | `TSTDRV1234567` |
| `netsuite.role.id` | `3` (Admin) or custom |
| `snowflake.database` | `NETSUITE_RAW` |
| `schedule.cron` | `0 0 */6 * * ?` (every 6 hours) |

## Tables Loaded
- TRANSACTION_LINES, TRANSACTIONS, ACCOUNTS, SUBSIDIARIES

## Incremental Strategy
- Bookmark: `TRANSACTION.LASTMODIFIEDDATE`
- NetSuite SuiteAnalytics limits concurrent queries — schedule during off-hours

## Monitoring
- Expected: 2K-20K lines per day
- SLA: Data in SDP within 8 hours of NetSuite posting
