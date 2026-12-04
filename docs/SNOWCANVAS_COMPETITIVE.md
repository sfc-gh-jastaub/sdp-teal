# SNOWCANVAS vs planning-tool slide canvases — competitive one-pager (planning)

**Positioning:** planning-tool slide canvases are presentation canvases on top of the competitor's proprietary planning cube. SNOWCANVAS is the decision canvas on the data the customer already governs in Snowflake: no copy, no second security model, no separate licence.

> **Evidence status.** We have the **post text** of the competitor's "Built with Frames – Slides" announcement, but not the videos, which are behind a LinkedIn login. Every competitor cell below carries one of these tags:
> - **CONFIRMED** means seen in a video. Nothing has that status yet.
> - **PARTIAL** means stated in post text only.
> - **NOT SEEN** means unverified.
>
> Do not present a row as parity until the VIDEO NOTES confirm it.

| Capability | planning-tool slide canvases | SNOWCANVAS (SDP v5.0) |
|---|---|---|
| Free-form canvas of live objects | NOT SEEN | ✅ 12-column snap grid: drag, resize from every edge, 8 frame types |
| Board-ready slides from the same objects | PARTIAL ("generate the whole deck…") | ✅ Present mode on any canvas, plus SnowCanvas narrated decks |
| AI builds the canvas or deck from a prompt | PARTIAL ("with a few prompts") | ✅ Prompt-to-Canvas: Cortex Analyst on `SV_HEPPNER_FINANCE` grounds the request, then Cortex lays out validated frames (≈35s) |
| Variance commentary next to the numbers | PARTIAL ("add their commentary on variances") | ✅ Narrative frame drafted by Cortex from the canvas, plus a commentary box on every deck slide |
| Collaboration on the same object | PARTIAL ("open the same Frame") | ✅ Frame comments with resolve/reopen (`CANVAS.FACT_FRAME_COMMENT`); the canvas is saved in Snowflake |
| Linked frames and write-back recalculation | NOT SEEN | ✅ Driver/grid → audited override (`FACT_OVERRIDE`, history, undo) → every frame recalculates (≈3.5s end to end) |
| Scenario side-by-side | NOT SEEN | ✅ Base / ML P10 / ML P90 toggle on the whole canvas; EBIT scenario frame; V×P revenue bridge |
| Sankey | NOT SEEN | ✅ Sankey frame and deck visual (revenue → cost of sales / opex / D&A → EBIT) |
| Explain a number | NOT SEEN | ✅ **"Why?"** on every frame: re-queries the frame, adds the calc chain, GL actuals and overrides; any figure not traceable to those sources is flagged |
| Data location | competitor cube (data is loaded into the planning tool) | **In place**: frames query `SDP_HEPPNER.CANVAS` secure views over the planning tables |
| Governance | the competitor's own permission model | **Snowflake RBAC + masking policy** on every frame (`CANVAS_MASKED` users see •••), with lineage and audit in Snowflake |
| ML forecast in the planning frame | NOT SEEN | ✅ KPI frames show the Snowflake ML forecast landing next to AC/BU/FC, with a P10–P90 band |
| Commercials | Per-seat planning licence | Consumption on the existing Snowflake contract |

## Talk track (60 seconds)
1. "You've seen canvases that sit on a planning cube. This one sits on your governed Snowflake data, with nothing copied."
2. Open the **CFO canvas** and show the EBIT gap: €9.6M forecast against €10.4M budget. Toggle the **ML P10/P90** scenario.
3. Move the **Q4 revenue driver** by +2%. Every frame recalculates, and the override is audited and can be undone.
4. Click **Why?** on EBIT. The answer is built only from the frame query, the calc chain and the GL actuals.
5. Type a prompt and get a new canvas in about 35 seconds. Switch to a masked role and the same frames show •••.

## Scope guardrails
- **Planning only.** No consolidation and no ERP-connector claims.
- competitor cells stay at PARTIAL or NOT SEEN until the video notes are reviewed.
- Prototype: write-back scales the Q3 Forecast for Q4 2026 (revenue, cost of sales, opex) by proportional breakback.
