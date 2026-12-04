"use client";
import { ReportFilterProvider } from "@/lib/report-filter";
import { ProReportProvider } from "@/components/reports/pro/cube";

export default function ReportsLayout({ children }: { children: React.ReactNode }) {
  return <ReportFilterProvider><ProReportProvider>{children}</ProReportProvider></ReportFilterProvider>;
}
