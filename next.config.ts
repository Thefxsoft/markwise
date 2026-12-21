import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Google's client libraries load protobuf files at run time, so keep them out of the bundle.
  serverExternalPackages: ["@google-cloud/speech", "@google-cloud/text-to-speech"],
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
};

export default nextConfig;
