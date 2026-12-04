"use client";

// Landing: pick the business. Choosing one sets the persona, data and labels for the rest of the demo.
import { useRouter } from "next/navigation";
import { CloudRain, RotateCcw, Wind } from "lucide-react";
import { BizIcon } from "@/components/teal/kit";
import { BUSINESS_ORDER, BUSINESSES } from "@/lib/teal/businesses";
import { STORY_DATE } from "@/lib/teal/signals";
import { useTeal } from "@/lib/teal/state";

export default function LandingPage() {
  const router = useRouter();
  const { setBiz, reset } = useTeal();

  function open(id: typeof BUSINESS_ORDER[number]) {
    setBiz(id);
    router.push("/dashboard");
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", padding: "56px 32px 40px", background: "linear-gradient(180deg, rgba(14,77,100,0.08) 0%, var(--bg-primary) 340px)" }}>
      <img src={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/snowflake-logo.svg`} alt="Snowflake" style={{ height: 26, marginBottom: 18 }} />
      <h1 style={{ fontSize: 30, fontWeight: 700, color: "var(--text-primary)", letterSpacing: "-0.01em" }}>Teal Enterprises</h1>
      <p style={{ fontSize: 14, color: "var(--text-secondary)", marginTop: 6, textAlign: "center", maxWidth: 620, lineHeight: 1.6 }}>
        One company, three businesses, the same morning. Pick a business: the persona, data and labels follow.
      </p>
      <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
        <span style={chip}><Wind size={12} /> Haze forecast from 17 Oct</span>
        <span style={chip}><CloudRain size={12} /> Heavy rain warning this afternoon</span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 300px))", gap: 20, marginTop: 36 }}>
        {BUSINESS_ORDER.map((id) => {
          const b = BUSINESSES[id];
          return (
            <button key={id} type="button" onClick={() => open(id)} className="card"
              style={{ textAlign: "left", cursor: "pointer", display: "flex", flexDirection: "column", gap: 14, padding: 22, font: "inherit", color: "inherit", border: "1px solid var(--bg-card-border)", transition: "box-shadow var(--transition-fast), transform var(--transition-fast)" }}
              onMouseEnter={(e) => { e.currentTarget.style.boxShadow = "0 0 0 1px var(--accent), var(--shadow-md)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.boxShadow = ""; }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ width: 40, height: 40, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(14,122,140,0.10)", color: "#137A8C" }}>
                  <BizIcon biz={b} size={20} />
                </span>
              </div>
              <div>
                <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text-primary)" }}>{b.name}</div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>{b.looksAfter}</div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: "var(--radius-sm)", background: "var(--bg-secondary)" }}>
                <span style={{ width: 28, height: 28, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 700, background: "var(--bg-card)", color: "var(--text-primary)", border: "1px solid var(--bg-card-border)" }}>{b.persona.initials}</span>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>{b.persona.name}</div>
                  <div style={{ fontSize: 10, color: "var(--text-muted)" }}>{b.persona.title}</div>
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 11, color: "var(--text-secondary)" }}>
                <span><b style={{ color: "var(--accent)" }}>Investigate</b> · {b.haze.name}</span>
                <span><b style={{ color: "var(--ai-spark)" }}>Approve</b> · {b.flood.name}</span>
              </div>
              <span className="btn-primary" style={{ textAlign: "center", marginTop: "auto" }}>Open as {b.persona.name.split(" ")[0]} →</span>
            </button>
          );
        })}
      </div>

      <div style={{ marginTop: 36, display: "flex", alignItems: "center", gap: 16, font: "var(--font-caption)", color: "var(--text-muted)" }}>
        <span>Singapore · {STORY_DATE}</span>
        <button className="btn-ghost" onClick={reset} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><RotateCcw size={12} /> Reset demo</button>
      </div>
    </div>
  );
}

const chip: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px", borderRadius: 999, fontSize: 11, fontWeight: 600, color: "var(--text-secondary)", background: "var(--bg-card)", border: "1px solid var(--bg-card-border)" };
