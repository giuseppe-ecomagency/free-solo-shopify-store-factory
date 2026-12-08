import type { NextConfig } from "next";

// Dynamic, DB-backed app: Cache Components disabled on purpose (reversible).
const nextConfig: NextConfig = {
  serverExternalPackages: ["sharp", "@shopify/theme-check-node", "playwright"],
  poweredByHeader: false,
  // Uploads go through Server Actions; Vercel caps request bodies at 4.5 MB, so the app does too.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" }, proxyClientMaxBodySize: "5mb" },
  async headers() {
    return [
      {
        source: "/p/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};

export default nextConfig;
