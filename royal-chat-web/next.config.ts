import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: "standalone", // self-hosted Docker image (see Dockerfile)
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
