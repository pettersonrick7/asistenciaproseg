import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {},
  outputFileTracingIncludes: {
    "/api/admin/reports/payroll/**/*": [
      "./src/features/reports/artifacts/fonts/*.ttf",
      "./src/features/reports/artifacts/fonts/OFL.txt",
    ],
  },
  async redirects() {
    return [
      {
        source: "/admin/schedule-exceptions",
        destination: "/admin/schedules/exceptions",
        permanent: true,
      },
      {
        source: "/admin/holidays",
        destination: "/admin/schedules/holidays",
        permanent: true,
      },
      {
        source: "/admin/supervisors",
        destination: "/admin/assignments/teams",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
