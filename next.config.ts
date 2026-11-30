import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev badge covered the first phone tab in the preview.
  devIndicators: false,
  images: {
    // Next serves resized board thumbnails from _next/image; AVIF first keeps
    // phone feeds light while the source in Supabase stays the original.
    formats: ["image/avif", "image/webp"],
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
        // A worker must be revalidated so a deploy is noticed promptly.
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=()",
          },
          // The CSP itself is set per request in src/middleware.ts so that it
          // can carry a nonce.
        ],
      },
    ];
  },
};

export default nextConfig;
