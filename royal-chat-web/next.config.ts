import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: "standalone", // self-hosted Docker image (see Dockerfile)
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  // Someone who isn't signed in (no session cookie) gets the public home page at "/", not an empty app.
  async rewrites() {
    return { beforeFiles: [{ source: "/", missing: [{ type: "cookie", key: "rc_session" }], destination: "/about" }], afterFiles: [], fallback: [] };
  },
};

export default nextConfig;
