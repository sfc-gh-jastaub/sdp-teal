# OpenFlow Template: Workday HCM → Snowflake

## Overview
Loads Workday HCM data (Worker, Position, Compensation) via Report-as-a-Service (RaaS) REST API into Snowflake. Full refresh daily — HCM data volumes are small enough for complete reload.

## Prerequisites
- OpenFlow or NiFi with HTTP/S connectivity to Workday
- Workday Integration System User (ISU) with RaaS access to Worker, Position, Compensation reports
- Custom Workday reports published as RaaS endpoints (JSON format)
- Snowflake target `WORKDAY_RAW.HCM`

## Configuration
| Parameter | Example |
|---|---|
| `workday.tenant` | `mycompany` |
| `workday.raas.url` | RaaS endpoint URL for Worker report |
| `workday.username` | `ISU_SDP_Integration` |
| `snowflake.database` | `WORKDAY_RAW` |
| `schedule.cron` | `0 0 5 * * ?` (daily at 5 AM) |

## Load Strategy
- **Full refresh** (not incremental) — Worker/Position/Compensation tables are fully reloaded daily
- HCM data typically < 100K rows total — full refresh completes in minutes
- SDP's mapping template handles point-in-time snapshots via `sdp_effective_date`

## Workday Report Requirements
Create 3 custom RaaS reports in Workday:
1. **SDP_Worker_Report:** Worker ID, Name, Hire Date, Term Date, Worker Type, Location, Country
2. **SDP_Position_Report:** Position ID, Job Family, Job Profile, Management Level, FTE%, Supervisory Org
3. **SDP_Compensation_Report:** Worker ID, Base Salary, Bonus Target, Benefits Cost, Currency

## Monitoring
- Expected: Full dataset < 100K rows
- Duration: 2-10 minutes for full refresh
- Alert: zero rows (Workday connectivity issue) or row count drop > 10% (data quality)
