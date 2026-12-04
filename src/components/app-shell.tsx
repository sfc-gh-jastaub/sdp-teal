"use client";
import { ReactNode, useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, ChevronRight, CloudRain, Gauge, Inbox, Layers, Moon, Palette, Repeat, Sun, Wind, type LucideIcon } from "lucide-react";
import { useTeal } from "@/lib/teal/state";
import { HostedBanner } from "@/components/teal/hosted-banner";

// Teal Enterprises shell: Snowflake mark + "Teal Enterprises · <business>", the persona, and the
// menu: Operations Dashboard · Agentic Campaign Hub · the two campaigns, relabelled per business
// (Scenario 1 opens Scenario & Plan, Scenario 2 opens Agent Review) · Under the hood (architecture).

const SIDEBAR_PALETTES: { name: string; gradient: string; light?: boolean }[] = [
  { name: "Deep Navy", gradient: "linear-gradient(180deg, #0B2545 0%, #13325B 60%, #172E4A 100%)" },
  { name: "Snowflake Blue", gradient: "linear-gradient(180deg, #11567F 0%, #1A6FA0 60%, #1D5F8A 100%)" },
  { name: "Arctic Teal", gradient: "linear-gradient(180deg, #0E4D64 0%, #137A8C 60%, #166A7A 100%)" },
  { name: "Slate", gradient: "linear-gradient(180deg, #1E293B 0%, #273548 60%, #2D3D50 100%)" },
  { name: "Charcoal", gradient: "linear-gradient(180deg, #18181B 0%, #27272A 60%, #1F1F23 100%)" },
  { name: "White", gradient: "linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 60%, #F1F5F9 100%)", light: true },
];
// Arctic Teal by default: it suits the company name.
const DEFAULT_PALETTE = 2;

interface NavItem { href: string; label: string; icon: LucideIcon; match: (path: string) => boolean }

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isEmbed = searchParams.get("embed") === "1";
  const { biz } = useTeal();
  const [light, setLight] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteIdx, setPaletteIdx] = useState(DEFAULT_PALETTE);
  const [collapsed, setCollapsed] = useState(false);
  // Saved sidebar settings are read after mount so server and first client render match.
  useEffect(() => {
    const saved = localStorage.getItem("teal-sidebar-color");
    if (saved != null) setPaletteIdx(Math.min(parseInt(saved, 10) || 0, SIDEBAR_PALETTES.length - 1));
    setCollapsed(localStorage.getItem("fdf-sidebar-collapsed") === "1");
  }, []);
  const palette = SIDEBAR_PALETTES[paletteIdx] ?? SIDEBAR_PALETTES[DEFAULT_PALETTE];
  const lightSidebar = palette.light === true;
  const sc = (dark: string, lt: string) => (lightSidebar ? lt : dark);

  // Page-header gradient follows the sidebar palette.
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty("--page-header-bg", palette.gradient.replace("180deg", "135deg"));
    root.setProperty("--page-header-text", lightSidebar ? "var(--text-primary)" : "#FFFFFF");
    root.setProperty("--page-header-text-sub", lightSidebar ? "var(--text-muted)" : "rgba(255,255,255,0.75)");
    root.setProperty("--page-header-badge-bg", lightSidebar ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.18)");
    root.setProperty("--page-header-logo-filter", lightSidebar ? "none" : "brightness(0) invert(1)");
  }, [palette, lightSidebar]);

  useEffect(() => {
    document.documentElement.classList.add("light");
    document.documentElement.classList.remove("dark");
  }, []);

  function toggleTheme() {
    const next = !light;
    setLight(next);
    document.documentElement.classList.toggle("light", next);
    document.documentElement.classList.toggle("dark", !next);
  }

  if (isEmbed || pathname === "/") {
    return <div style={{ minHeight: "100vh", overflowY: "auto", background: "var(--bg-primary)" }}><HostedBanner />{children}</div>;
  }

  const nav: NavItem[] = [
    { href: "/dashboard", label: "Operations Dashboard", icon: Gauge, match: (p) => p.startsWith("/dashboard") },
    { href: "/hub", label: "Agentic Campaign Hub", icon: Inbox, match: (p) => p.startsWith("/hub") },
    { href: "/scenario", label: biz.haze.name, icon: Wind, match: (p) => p.startsWith("/scenario") },
    { href: "/review", label: biz.flood.name, icon: CloudRain, match: (p) => p.startsWith("/review") },
    { href: "/under-the-hood", label: "Under the hood", icon: Layers, match: (p) => p.startsWith("/under-the-hood") },
  ];
  const sw = collapsed ? 56 : 244;
  const muted = sc("rgba(255,255,255,0.6)", "var(--text-muted)");
  const divider = sc("1px solid rgba(255,255,255,0.08)", "1px solid var(--bg-card-border)");

  return (
    <div style={{ display: "flex", height: "100vh", overflow: "hidden" }}>
      <aside className={lightSidebar ? "sidebar-light" : "sidebar-dark"} style={{ width: sw, minWidth: sw, transition: "width 180ms cubic-bezier(0.16,1,0.3,1), min-width 180ms cubic-bezier(0.16,1,0.3,1)", background: palette.gradient, borderRight: sc("1px solid rgba(255,255,255,0.06)", "1px solid var(--bg-card-border)"), boxShadow: "var(--shadow-md)", display: "flex", flexDirection: "column", zIndex: 10, height: "100vh", overflow: "hidden" }}>
        <div style={{ padding: collapsed ? "12px 0" : "20px 16px 16px", borderBottom: divider, display: "flex", flexDirection: "column", alignItems: collapsed ? "center" : "flex-start", flexShrink: 0 }}>
          <img src={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/snowflake-logo.svg`} alt="Snowflake" style={{ height: collapsed ? 20 : 22, marginBottom: collapsed ? 0 : 10, filter: lightSidebar ? "none" : "brightness(0) invert(1)" }} />
          {!collapsed && (
            <>
              <p style={{ fontSize: 13, color: sc("#FFFFFF", "var(--text-primary)"), fontWeight: 600, lineHeight: 1.3 }}>Teal Enterprises</p>
              <p style={{ fontSize: 10, color: muted, marginTop: 2 }}>{biz.name} · Singapore</p>
            </>
          )}
        </div>

        {!collapsed && (
          <div style={{ padding: "12px 16px", borderBottom: divider, flexShrink: 0 }}>
            <div style={{ fontSize: 9, textTransform: "uppercase", color: sc("rgba(255,255,255,0.5)", "var(--text-muted)"), letterSpacing: 0.5, fontWeight: 600, marginBottom: 6 }}>Persona</div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ width: 30, height: 30, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, background: sc("rgba(255,255,255,0.14)", "var(--bg-secondary)"), color: sc("#fff", "var(--text-primary)"), flexShrink: 0 }}>{biz.persona.initials}</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: sc("#fff", "var(--text-primary)") }}>{biz.persona.name}</div>
                <div style={{ fontSize: 10, color: muted, lineHeight: 1.35 }}>{biz.persona.title}</div>
              </div>
            </div>
            <Link href="/" style={{ display: "inline-flex", alignItems: "center", gap: 5, marginTop: 10, fontSize: 10, fontWeight: 600, color: sc("rgba(255,255,255,0.75)", "var(--accent)"), textDecoration: "none" }}>
              <Repeat size={11} /> Switch business
            </Link>
          </div>
        )}

        <nav style={{ flex: 1, padding: "10px 0", overflowY: "auto", minHeight: 0 }}>
          {nav.map((item) => {
            const active = item.match(pathname);
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} className={`nav-item${active ? " active" : ""}`} title={collapsed ? item.label : undefined}
                style={{ display: "flex", alignItems: "center", justifyContent: collapsed ? "center" : "flex-start", gap: collapsed ? 0 : 9, padding: collapsed ? "10px 0" : "8px 16px", fontSize: 12, textDecoration: "none", margin: collapsed ? "1px 4px" : "1px 6px", borderRadius: "var(--radius-sm)" }}>
                <Icon size={15} />
                {!collapsed && <span style={{ flex: 1 }}>{item.label}</span>}
                {!collapsed && <span style={{ fontSize: 8, background: "rgba(41,181,232,0.15)", color: "#29B5E8", padding: "1px 5px", borderRadius: 6, fontWeight: 600 }}>AI</span>}
              </Link>
            );
          })}
        </nav>

        <div style={{ flexShrink: 0, borderTop: sc("1px solid rgba(255,255,255,0.06)", "1px solid var(--bg-card-border)") }}>
          {!collapsed && paletteOpen && (
            <div className="sidebar-palette">
              {SIDEBAR_PALETTES.map((p, i) => (
                <button key={p.name} className={`sidebar-palette-swatch${i === paletteIdx ? " active" : ""}`} title={p.name} style={{ background: p.gradient }} onClick={() => { setPaletteIdx(i); localStorage.setItem("teal-sidebar-color", String(i)); }} />
              ))}
            </div>
          )}
          <div style={{ display: "flex", alignItems: "center" }}>
            <button onClick={toggleTheme} style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: collapsed ? "center" : "flex-start", gap: 6, background: "transparent", border: "none", color: sc("rgba(255,255,255,0.5)", "var(--text-muted)"), fontSize: 10, cursor: "pointer", padding: collapsed ? "8px 0" : "8px 16px" }}>
              {light ? <Moon size={12} /> : <Sun size={12} />}
              {!collapsed && (light ? "Dark Mode" : "Light Mode")}
            </button>
            {!collapsed && (
              <button onClick={() => setPaletteOpen(!paletteOpen)} style={{ background: "transparent", border: "none", color: paletteOpen ? "#29B5E8" : sc("rgba(255,255,255,0.5)", "var(--text-muted)"), cursor: "pointer", padding: "8px", display: "flex", alignItems: "center" }} title="Sidebar color">
                <Palette size={12} />
              </button>
            )}
          </div>
          <button onClick={() => setCollapsed((prev) => { localStorage.setItem("fdf-sidebar-collapsed", prev ? "0" : "1"); return !prev; })} className="sidebar-collapse-btn">
            {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
            {!collapsed && "Collapse"}
          </button>
        </div>
      </aside>

      <main style={{ flex: 1, padding: 0, overflowY: "auto", position: "relative", background: "var(--bg-primary)" }}>
        <HostedBanner />
        <div style={{ padding: "24px 32px" }}>{children}</div>
      </main>
    </div>
  );
}
