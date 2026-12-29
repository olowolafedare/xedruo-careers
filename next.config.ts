import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  experimental: {
    agentFeedback: true,
  },
  // Search engines and link previews get the title and description in the first part
  // of the page. For everyone else the page starts showing before those are ready.
  htmlLimitedBots: /bot|crawl|spider|slurp|google|bing|facebookexternalhit|whatsapp|telegram|embedly|quora|pinterest|preview/i,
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

import("@opennextjs/cloudflare").then((m) => m.initOpenNextCloudflareForDev());
