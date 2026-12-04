// SNOWCANVAS canvas persistence (CANVAS.DIM_CANVAS / DIM_FRAME / FACT_FRAME_LINK). Server-only.
import { executeQuery } from "@/lib/snowflake";
import { Canvas, Frame, sanitizeFrame, starterCanvas } from "./frames";

const DB = process.env.SNOWFLAKE_DATABASE || "SDP_INSUREME";
export const C = `${DB}.CANVAS`;

export async function loadCanvas(id: string): Promise<Canvas | null> {
  const [cv, fr, ln] = await Promise.all([
    executeQuery<any>(`SELECT CANVAS_ID, NAME, PERSONA, VERSION_ID, PROMPT FROM ${C}.DIM_CANVAS WHERE CANVAS_ID = ?`, [id]),
    executeQuery<any>(`SELECT FRAME_ID, TYPE, TITLE, X, Y, W, H, CONFIG FROM ${C}.DIM_FRAME WHERE CANVAS_ID = ? ORDER BY Y, X`, [id]),
    executeQuery<any>(`SELECT l.SOURCE_FRAME, l.TARGET_FRAME, l.LINK_TYPE FROM ${C}.FACT_FRAME_LINK l JOIN ${C}.DIM_FRAME f ON f.FRAME_ID = l.SOURCE_FRAME WHERE f.CANVAS_ID = ?`, [id]),
  ]);
  if (!cv[0]) return starterCanvas(id);
  const frames = fr.map(r => sanitizeFrame({ id: r.FRAME_ID, type: r.TYPE, title: r.TITLE, x: r.X, y: r.Y, w: r.W, h: r.H, config: typeof r.CONFIG === "string" ? JSON.parse(r.CONFIG) : r.CONFIG })).filter(Boolean) as Frame[];
  return { id, name: cv[0].NAME, persona: cv[0].PERSONA, versionId: Number(cv[0].VERSION_ID) || 3, prompt: cv[0].PROMPT, frames,
    links: ln.map(l => ({ source: l.SOURCE_FRAME, target: l.TARGET_FRAME, type: l.LINK_TYPE })) };
}

export async function saveCanvas(c: Canvas) {
  const frames = c.frames.map(sanitizeFrame).filter(Boolean) as Frame[];
  await executeQuery(`MERGE INTO ${C}.DIM_CANVAS t USING (SELECT ? AS ID, ? AS NAME, ? AS PERSONA, ? AS V, ? AS P) s ON t.CANVAS_ID = s.ID
    WHEN MATCHED THEN UPDATE SET NAME = s.NAME, PERSONA = s.PERSONA, VERSION_ID = s.V, UPDATED_AT = CURRENT_TIMESTAMP()
    WHEN NOT MATCHED THEN INSERT (CANVAS_ID, NAME, PERSONA, VERSION_ID, PROMPT, OWNER_ROLE) VALUES (s.ID, s.NAME, s.PERSONA, s.V, s.P, CURRENT_ROLE())`,
    [c.id, c.name.slice(0, 200), c.persona || null, c.versionId || 3, c.prompt || null]);
  await executeQuery(`DELETE FROM ${C}.FACT_FRAME_LINK WHERE SOURCE_FRAME IN (SELECT FRAME_ID FROM ${C}.DIM_FRAME WHERE CANVAS_ID = ?)`, [c.id]);
  await executeQuery(`DELETE FROM ${C}.DIM_FRAME WHERE CANVAS_ID = ?`, [c.id]);
  if (frames.length) await executeQuery(`INSERT INTO ${C}.DIM_FRAME (FRAME_ID, CANVAS_ID, TYPE, TITLE, X, Y, W, H, CONFIG)
    SELECT f.value:id::STRING, ?, f.value:type::STRING, f.value:title::STRING, f.value:x, f.value:y, f.value:w, f.value:h, f.value:config FROM TABLE(FLATTEN(PARSE_JSON(?))) f`,
    [c.id, JSON.stringify(frames)]);
  const ids = new Set(frames.map(f => f.id));
  const links = (c.links || []).filter(l => ids.has(l.source) && ids.has(l.target) && ["FILTER", "DRIVER", "DRILL"].includes(l.type));
  if (links.length) await executeQuery(`INSERT INTO ${C}.FACT_FRAME_LINK (SOURCE_FRAME, TARGET_FRAME, LINK_TYPE)
    SELECT f.value:source::STRING, f.value:target::STRING, f.value:type::STRING FROM TABLE(FLATTEN(PARSE_JSON(?))) f`, [JSON.stringify(links)]);
}

