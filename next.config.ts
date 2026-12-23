import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // Shared look and product pictures, shipped as TypeScript source.
  transpilePackages: ["@water-os/ui"],
  // Product photos are uploaded through a server action (the API allows up to 5 MB).
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
};

export default config;
