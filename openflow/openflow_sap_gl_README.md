# OpenFlow Template: SAP S/4HANA GL → Snowflake

## Overview

This NiFi flow template loads SAP S/4HANA general ledger journal entries (BKPF/BSEG equivalent via OData) into Snowflake's raw layer. SDP's mapping template (`db/mappings/mapping_sap_gl.sql`) then transforms this raw data into the SDP staging format.

## Prerequisites

- **OpenFlow instance:** Snowflake-managed NiFi (OpenFlow GA Nov 2025) or self-hosted NiFi 1.20+
- **SAP access:** Service account with `API_JOURNALENTRYITEMBASIC_SRV` OData read access
- **Snowflake:** Target database and schema created (e.g., `SAP_RAW.S4HANA`)
- **Network:** SAP hostname reachable from OpenFlow (PrivateLink recommended for production)

## Configuration

Import `openflow_sap_gl.json` into OpenFlow, then edit the parameter context `SAP GL Parameters`:

| Parameter | Description | Example |
|---|---|---|
| `sap.hostname` | SAP S/4HANA HTTPS endpoint | `https://my-s4hana.example.com` |
| `sap.odata.service` | OData service path | `/sap/opu/odata/sap/API_JOURNALENTRYITEMBASIC_SRV` |
| `sap.client` | SAP client number | `100` |
| `sap.username` | Service account | `SDP_INTEGRATION` |
| `sap.password` | Service account password (sensitive) | *(set in NiFi UI)* |
| `snowflake.account` | Snowflake account identifier | `myorg-myaccount` |
| `snowflake.database` | Target raw database | `SAP_RAW` |
| `snowflake.schema` | Target raw schema | `S4HANA` |
| `snowflake.warehouse` | Loading warehouse | `SDP_WH` |
| `schedule.cron` | Load schedule | `0 0 */2 * * ?` (every 2 hours) |

## Incremental Strategy

- **Bookmark column:** `LastChangeDate` on the OData entity
- **First run:** Full historical load (may take 1-4 hours depending on data volume)
- **Subsequent runs:** Only records where `LastChangeDate >= last_successful_watermark`
- **Watermark storage:** NiFi state (processor-local), persisted across restarts

## Tables Created in Snowflake

| Table | Description | Estimated Rows/Month |
|---|---|---|
| `SAP_RAW.S4HANA.BKPF` | Journal entry headers | 50K-500K |
| `SAP_RAW.S4HANA.BSEG` | Journal entry line items | 500K-5M |
| `SAP_RAW.S4HANA.T001` | Company code master | <100 (reference) |

## Scheduling

| Scenario | Recommended Schedule | Expected Duration |
|---|---|---|
| Daily actuals close | `0 0 6 * * ?` (6 AM daily) | 5-30 min |
| Near-real-time | `0 0 */2 * * ?` (every 2 hours) | 2-10 min |
| Monthly batch | `0 0 2 1 * ?` (1st of month, 2 AM) | 30-120 min |

## Monitoring

- **Expected row count:** 10K-100K new lines per day (varies by company size)
- **Zero-row alert:** If 3 consecutive runs produce 0 rows, check SAP connectivity
- **Latency SLA:** GL actuals available in SDP within 4 hours of SAP posting
- **Error handling:** Failed records routed to dead-letter queue; alert on >1% failure rate

## Security

- **Credentials:** Store SAP password in NiFi's encrypted credential store (not plaintext)
- **Network:** Use Snowflake PrivateLink for Snowflake connectivity; SAP PrivateLink or VPN for SAP
- **IP allowlisting:** If SAP requires IP allowlisting, add OpenFlow's egress IPs
