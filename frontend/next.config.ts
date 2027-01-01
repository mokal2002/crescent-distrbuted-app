import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: [
    "http://localhost:3000",
    "http://localhost:3002",
    "http://192.168.1.6:3000",
    "http://192.168.1.6:3002",
    "192.168.1.6",
  ],
  serverExternalPackages: ["pino"],
  images: {
    unoptimized: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/listing/:slug",
        destination: "/services/:slug",
        permanent: true,
      },
      {
        source: "/listings",
        destination: "/services",
        permanent: true,
      },
      {
        source: "/listing-category/:slug",
        destination: "/categories/:slug",
        permanent: true,
      },
      {
        source: "/provider/:id",
        destination: "/providers/:id",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
