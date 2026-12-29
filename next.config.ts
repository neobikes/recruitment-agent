import type { NextConfig } from "next";

const pageHeaders = [
  { key: "X-Robots-Tag", value: "noindex" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=()" },
];

// The proxy sets the policy of the pages; these paths answer programs and are left out of its matcher.
const programHeaders = [
  { key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" },
  { key: "Cache-Control", value: "no-store" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Either of these two, left on, lets `next dev` write an AGENTS.md into this folder.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // A lockfile in a folder above would otherwise be taken for the root.
  turbopack: { root: import.meta.dirname },
  async headers() {
    return [
      { source: "/:path*", headers: pageHeaders },
      { source: "/api/:path*", headers: programHeaders },
      { source: "/openapi.json", headers: programHeaders },
      { source: "/.well-known/:path*", headers: programHeaders },
    ];
  },
};

export default nextConfig;
