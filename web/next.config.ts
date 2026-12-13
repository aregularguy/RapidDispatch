import type { NextConfig } from "next";

/** Where the RapidDispatch API runs. The browser calls /api/*, and Next.js forwards it here. */
// Trailing slashes are stripped: "https://api.example.com/" would otherwise produce "//bookings".
const API_URL = (process.env.API_URL ?? "http://localhost:4000").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  // Self-contained server for the Docker image (next.config, incl. the API_URL rewrite, is baked in at build).
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/:path*` }];
  },
};

export default nextConfig;
