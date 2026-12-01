import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  devIndicators: false,
  allowedDevOrigins: [
    "192.168.1.12",
    "100.70.116.44",
    "node.tail9591a1.ts.net",
    "*.tail9591a1.ts.net",
  ],
};

export default nextConfig;
