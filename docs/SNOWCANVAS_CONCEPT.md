# SNOWCANVAS — Concept Brief (SDP v5.0, Planning)

**SNOWCANVAS: the governed decision canvas where plans, forecasts and AI live on the data — no copies.**

A canvas is a free-form board of *frames* (grid, chart, KPI, driver input, scenario compare, narrative, AI insight, Sankey). Every frame is a scoped live query on the governed SDP tables in Snowflake. Driver edits write back as audited overrides and recalculate through the SDP calc DAG. Cortex builds canvases from a prompt, drafts the commentary and explains every number ("Why?"). The existing SnowCanvas deck player becomes the presentation mode.

## Competitor validation status
The source videos could not be viewed (login wall). The only thing available is the post text of "Built with Frames – Slides". Until VIDEO NOTES are supplied, **nothing below may be shown to a customer as competitor parity.**

| # | competitor concept | Status | Evidence |
|---|---|---|---|
| H1 | Free-form canvas | NOT SEEN | — |
| H2 | Frames as reusable containers | NOT SEEN | — |
| H3 | Live, linked frames | NOT SEEN | — |
| H4 | Narrative + numbers | PARTIAL | Post: "add their commentary on variances directly" |
| H5 | AI-assisted creation | PARTIAL | Post: "generate the whole deck inside the competitor's tool with a few prompts" |
| H6 | Collaboration | PARTIAL | Post: "regional finance managers can then open the same Frame" |
| H7 | Scenario side-by-side | NOT SEEN | — |
| — | Sankey frame | NOT SEEN | Video title only |

## Concept map
| Competitor concept (status) | SNOWCANVAS | Snowflake-native differentiator |
|---|---|---|
| Canvas on a proprietary cube (NOT SEEN) | Canvas on **data in place**, read through `CANVAS` secure views | No extract/load into a planning engine |
| AI assistant on the model (PARTIAL) | Prompt-to-Canvas via **Cortex Analyst** on `SV_HEPPNER_FINANCE`, plus Cortex Agents | The LLM runs inside the security perimeter, over structured and unstructured data |
| Linked recalculation (NOT SEEN) | Driver frame → `FACT_OVERRIDE` → calc DAG → linked frames refresh; KPI frames show **ML forecast** next to plan | Deterministic and probabilistic results in one frame |
| Comments / sharing (PARTIAL) | Frame comments plus **RBAC, row access and masking policies** per frame | Same governance as the rest of the enterprise; lineage and audit through ACCESS_HISTORY |
| Scenario versions (NOT SEEN) | Scenario toggle and compare frame; forks via **zero-copy clone**; "as planned on date X" via **Time Travel** | Instant forks with no duplicated storage |
| Explain a number (NOT SEEN) | **Lineage-grounded "Why?"** using the frame query, the calc audit log and the GL drill | Explanations trace back to the GL actuals rows, with no invented numbers |
| Separate licence (NOT SEEN) | **Consumption-based** | No per-seat planning licence |

Scope: planning only. There is no consolidation scope and there are no ERP connectors; data is already in Snowflake.
