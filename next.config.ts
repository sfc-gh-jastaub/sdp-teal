import type { NextConfig } from "next";

const isPages = process.env.BUILD_TARGET === "pages";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  output: isPages ? "export" : "standalone",
  ...(basePath ? { basePath, assetPrefix: basePath } : {}),
  ...(isPages ? { images: { unoptimized: true }, trailingSlash: true } : {}),
  serverExternalPackages: ["snowflake-sdk"],
  typescript: { ignoreBuildErrors: false },
  eslint: { ignoreDuringBuilds: true },
  experimental: {
    serverActions: { allowedOrigins: ["*.snowflakecomputing.app", "localhost:8000"] },
  },
};
export default nextConfig;
