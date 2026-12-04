# OpenFlow Template: Generic JDBC → Snowflake

## Overview
Generic template for loading data from any JDBC-compatible database (PostgreSQL, MySQL, SQL Server, DB2, etc.) into Snowflake. Use this when no ERP-specific template exists.

## Prerequisites
- OpenFlow or NiFi with the appropriate JDBC driver JAR for your source database
- Read-only service account on the source database
- Snowflake target database and schema created

## Configuration
| Parameter | Description | Example |
|---|---|---|
| `source.jdbc.url` | JDBC connection string | `jdbc:postgresql://host:5432/mydb` |
| `source.jdbc.driver` | JDBC driver class | `org.postgresql.Driver` |
| `source.username` | DB username | `sdp_readonly` |
| `source.sql.query` | Extraction query (use `${watermark}` for incremental) | `SELECT * FROM gl WHERE modified_at >= '${watermark}'` |
| `source.incremental.column` | Column for watermark (empty = full refresh) | `modified_at` |
| `snowflake.database` | Target database | `ERP_RAW` |
| `snowflake.table` | Target table | `GL_ENTRIES` |

## Supported Source Databases
| Database | JDBC Driver | Notes |
|---|---|---|
| PostgreSQL | `org.postgresql.Driver` | Download from postgresql.org |
| MySQL | `com.mysql.cj.jdbc.Driver` | MySQL Connector/J 8.x |
| SQL Server | `com.microsoft.sqlserver.jdbc.SQLServerDriver` | mssql-jdbc |
| IBM DB2 | `com.ibm.db2.jcc.DB2Driver` | db2jcc4.jar |
| MariaDB | `org.mariadb.jdbc.Driver` | mariadb-java-client |

## Incremental vs Full Refresh
- **Incremental:** Include `${watermark}` in your SQL query. NiFi tracks the last-seen value.
- **Full refresh:** Remove `${watermark}` from query. Set schedule accordingly (daily/weekly).

## After Loading
Once data is in Snowflake, create a mapping view (`db/mappings/`) that transforms the raw table to SDP's `STG_GL_IMPORT` format. Use the SAP mapping template as a structural reference.

## Monitoring
- Check NiFi provenance events for row counts and timing
- Set NiFi bulletin alerts for connection failures or zero-row runs
- Monitor Snowflake query history for COPY INTO performance
