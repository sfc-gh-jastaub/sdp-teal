"use client";
import { MaintainMenu } from "@/components/maintain-menu";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  badge?: string;
  right?: React.ReactNode;
  hideLogo?: boolean;
  sticky?: boolean;
}

export function PageHeader({ title, subtitle, badge, right, hideLogo, sticky }: PageHeaderProps) {
  return (
    <div className={`page-header${sticky ? " page-header-sticky" : ""}`}>
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <h1>{title}</h1>
          {badge && <span className="page-header-badge">{badge}</span>}
        </div>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {right}
        <MaintainMenu />
        {!hideLogo && (
          <span style={{ display: "flex", alignItems: "center", height: 40, padding: "4px 10px", background: "#fff", borderRadius: 8, boxShadow: "0 1px 3px rgba(0,0,0,0.15)" }}>
            <img
              src={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/customer-logo.svg`}
              alt="Customer logo"
              style={{ height: 30, width: "auto", pointerEvents: "none" }}
            />
          </span>
        )}
      </div>
    </div>
  );
}
