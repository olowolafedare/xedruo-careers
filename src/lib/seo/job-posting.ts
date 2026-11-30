import { JobPostingSchema } from "./types";

export interface JobPostingData {
  title: string;
  description: string;
  companyName: string;
  companyUrl?: string;
  companyLogo?: string;
  location: {
    type: "Place";
    address: {
      type: "PostalAddress";
      streetAddress?: string;
      addressLocality?: string;
      addressRegion?: string;
      addressCountry: string;
      postalCode?: string;
    };
  } | {
    type: "Place";
    address: {
      type: "PostalAddress";
      addressCountry: string;
    };
    jobLocationType: "TELECOMMUTE";
    applicantLocationRequirements: {
      type: "Country";
      name: string;
    }[];
  };
  employmentType: "FULL_TIME" | "PART_TIME" | "CONTRACTOR" | "TEMPORARY" | "INTERN" | "OTHER";
  workplaceType: "ONSITE" | "REMOTE" | "HYBRID";
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
  experienceLevel?: string;
  datePosted: string;
  validThrough: string;
  jobId: string;
  originalUrl?: string;
  applicationUrl?: string;
}

export function generateJobPostingSchema(data: JobPostingData): JobPostingSchema {
  const employmentTypeMap: Record<string, JobPostingData["employmentType"]> = {
    full_time: "FULL_TIME",
    part_time: "PART_TIME",
    contract: "CONTRACTOR",
    temporary: "TEMPORARY",
    internship: "INTERN",
    freelance: "OTHER",
  };
  
  const workplaceTypeMap: Record<string, JobPostingData["workplaceType"]> = {
    onsite: "ONSITE",
    remote: "REMOTE",
    hybrid: "HYBRID",
  };
  
  const baseSchema: JobPostingSchema = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: data.title,
    description: data.description,
    identifier: {
      "@type": "PropertyValue",
      name: "Hireuo",
      value: data.jobId,
    },
    datePosted: data.datePosted,
    validThrough: data.validThrough,
    employmentType: employmentTypeMap[data.employmentType] || "OTHER",
    hiringOrganization: {
      "@type": "Organization",
      name: data.companyName,
      ...(data.companyUrl && { url: data.companyUrl }),
      ...(data.companyLogo && { logo: data.companyLogo }),
    },
    jobLocationType: data.workplaceType === "remote" ? "TELECOMMUTE" : undefined,
  };
  
  if (data.workplaceType === "remote" && "jobLocationType" in data.location) {
    return {
      ...baseSchema,
      jobLocation: {
        "@type": "Place",
        address: {
          "@type": "PostalAddress",
          addressCountry: data.location.address.addressCountry,
        },
      },
      applicantLocationRequirements: data.location.applicantLocationRequirements.map(loc => ({
        "@type": "Country",
        name: loc.name,
      })),
    };
  }
  
  return {
    ...baseSchema,
    jobLocation: {
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        ...(data.location.address.streetAddress && { streetAddress: data.location.address.streetAddress }),
        ...(data.location.address.addressLocality && { addressLocality: data.location.address.addressLocality }),
        ...(data.location.address.addressRegion && { addressRegion: data.location.address.addressRegion }),
        addressCountry: data.location.address.addressCountry,
        ...(data.location.address.postalCode && { postalCode: data.location.address.postalCode }),
      },
    },
  };
}

export function generateItemListSchema(items: Array<{ url: string; name: string; position: number }>) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: items.map(item => ({
      "@type": "ListItem",
      position: item.position,
      url: item.url,
      name: item.name,
    })),
  };
}

export function generateBreadcrumbSchema(items: Array<{ url: string; name: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}