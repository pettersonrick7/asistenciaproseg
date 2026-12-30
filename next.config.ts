import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {},
  // Evita que Turbopack empaquete firebase-admin en Vercel (rompe jwks-rsa/jose ESM).
  serverExternalPackages: ["firebase-admin"],
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
      },
    ];
  },
};

export default nextConfig;
