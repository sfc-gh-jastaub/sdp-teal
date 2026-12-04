"use client";

// Slim strip shown only on the hosted demo (GitHub Pages build): what is real, and that nothing is sent.
import { IS_PAGES } from "@/lib/api-fetch";

/** Where the guide lives: the try build sits at <site>/try, so the guide is one level up. */
const GUIDE = `${(process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/try\/?$/, "")}/`;

export function HostedBanner() {
  if (!IS_PAGES) return null;
  return (
    <div id="hosted-demo-banner" style={{
      display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "7px 16px", fontSize: 11.5, lineHeight: 1.45,
      background: "linear-gradient(90deg, rgba(19,122,140,0.12), rgba(41,181,232,0.10))", borderBottom: "1px solid rgba(19,122,140,0.25)",
      color: "var(--text-secondary)",
    }}>
      <span style={{ fontWeight: 700, color: "#137A8C", letterSpacing: "0.06em", textTransform: "uppercase", fontSize: 10 }}>Hosted demo</span>
      <span>Runs in your browser on data captured from Snowflake: real NEA PSI, the ML forecast, Cortex Agent runs and AI drafts. Your clicks are saved in this browser only; nothing is sent.</span>
      <a href={GUIDE} style={{ marginLeft: "auto", fontWeight: 600, color: "#137A8C", textDecoration: "none", whiteSpace: "nowrap" }}>← Back to the guide</a>
    </div>
  );
}
