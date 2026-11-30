import { MetadataRoute } from "next";

const BASE_URL = process.env.HIREUO_APP_ORIGIN || "https://hireuo.xedruo.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: [
        "/",
        "/jobs",
        "/jobs/",
        "/jobs/*",
      ],
      disallow: [
        "/api/",
        "/_next/",
        "/static/",
        "/recruiter/",
        "/candidate/",
        "/account",
        "/portal-selection",
        "/recruiter-onboarding",
        "/admin-access",
        "/start",
        "/*?*utm_*",
        "/*?*fbclid*",
        "/*?*gclid*",
      ],
    },
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: BASE_URL,
  };
}