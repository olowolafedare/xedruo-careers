import type { Metadata } from "next";

export const instant = false;

export const metadata: Metadata = {
  title: "Find a job",
  // Searches and filters show the same jobs, so Google treats them all as this page.
  alternates: { canonical: "https://hireuo.xedruo.com/jobs" },
  description:
    "Browse verified open roles by title, location, industry, experience level and salary.",
};

export { default } from "../../../src/app/(public)/jobs/page";
