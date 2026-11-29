import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev badge covered the first phone tab in the preview.
  devIndicators: false,
  images: {
    // Board photos live in the project's public Supabase bucket.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          // The CSP itself is set per request in src/middleware.ts so that it
          // can carry a nonce.
        ],
      },
    ];
  },
};

export default nextConfig;
