import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/jobs"],
        disallow: [
          "/account/",
          "/account",
          "/applicant",
          "/candidate/",
          "/candidate",
          "/recruiter/",
          "/recruiter",
          "/api/",
          "/api",
          "/portal-selection",
          "/auth/",
          "/auth",
        ],
      },
    ],
    sitemap: "https://hireuo.xedruo.com/sitemap.xml",
  };
}
