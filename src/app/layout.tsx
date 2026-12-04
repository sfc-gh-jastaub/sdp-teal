import type { Metadata } from "next";
import "./globals.css";
import "./editorial.css";
import { ClientProviders } from "./providers";

export const metadata: Metadata = {
  title: "SDP - Teal",
  description: "Teal Enterprises: agentic campaigns for insurance, automotive and energy on Snowflake",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ClientProviders>{children}</ClientProviders>
      </body>
    </html>
  );
}
