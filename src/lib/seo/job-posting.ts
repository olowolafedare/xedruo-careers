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
  employmentType: "full_time" | "part_time" | "contract" | "temporary" | "internship" | "freelance";
  workplaceType: "onsite" | "remote" | "hybrid";
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
  experienceLevel?: string;
  datePosted: string;
  /** Left out for a job with no closing date. */
  validThrough?: string;
  jobId: string;
  /** People apply on this page's own site. */
  directApply?: boolean;
  originalUrl?: string;
  applicationUrl?: string;
}

/** Google reads the description as HTML, so plain text gets its line breaks and nothing else. */
export function toDescriptionHtml(sections: { title?: string; text: string | null | undefined }[]) {
  const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return sections
    .filter(({ text }) => text?.trim())
    .map(({ title, text }) => `${title ? `<p><strong>${escape(title)}</strong></p>` : ""}<p>${escape(text!.trim()).replace(/\r?\n/g, "<br>")}</p>`)
    .join("");
}

export function generateJobPostingSchema(data: JobPostingData): JobPostingSchema {
  const employmentTypeMap: Record<JobPostingData["employmentType"], JobPostingSchema["employmentType"]> = {
    full_time: "FULL_TIME",
    part_time: "PART_TIME",
    contract: "CONTRACTOR",
    temporary: "TEMPORARY",
    internship: "INTERN",
    freelance: "OTHER",
  };
  
  const workplaceTypeMap: Record<JobPostingData["workplaceType"], JobPostingSchema["jobLocationType"]> = {
    onsite: undefined,
    remote: "TELECOMMUTE",
    hybrid: undefined,
  };
  
  const isRemote = data.workplaceType === "remote";
  const isRemoteLocation = isRemote && "jobLocationType" in data.location;
  
  const jobLocation = (() => {
    if (isRemoteLocation) {
      const remoteLocation = data.location as {
        type: "Place";
        address: { type: "PostalAddress"; addressCountry: string };
        jobLocationType: "TELECOMMUTE";
        applicantLocationRequirements: { type: "Country"; name: string }[];
      };
      
      return {
        "@type": "Place",
        address: {
          "@type": "PostalAddress",
          addressCountry: remoteLocation.address.addressCountry,
        },
      } as const;
    }
    
    const onsiteLocation = data.location as {
      type: "Place";
      address: {
        type: "PostalAddress";
        streetAddress?: string;
        addressLocality?: string;
        addressRegion?: string;
        addressCountry: string;
        postalCode?: string;
      };
    };
    
    return {
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        ...(onsiteLocation.address.streetAddress && { streetAddress: onsiteLocation.address.streetAddress }),
        ...(onsiteLocation.address.addressLocality && { addressLocality: onsiteLocation.address.addressLocality }),
        ...(onsiteLocation.address.addressRegion && { addressRegion: onsiteLocation.address.addressRegion }),
        addressCountry: onsiteLocation.address.addressCountry,
        ...(onsiteLocation.address.postalCode && { postalCode: onsiteLocation.address.postalCode }),
      },
    } as const;
  })();
  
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
    ...(data.validThrough && { validThrough: data.validThrough }),
    ...(data.directApply !== undefined && { directApply: data.directApply }),
    employmentType: employmentTypeMap[data.employmentType] || "OTHER",
    hiringOrganization: {
      "@type": "Organization",
      name: data.companyName,
      ...(data.companyUrl && { url: data.companyUrl }),
      ...(data.companyLogo && { logo: data.companyLogo }),
    },
    jobLocation,
    jobLocationType: workplaceTypeMap[data.workplaceType],
  };
  
  if (isRemoteLocation) {
    const remoteLocation = data.location as {
      type: "Place";
      address: { type: "PostalAddress"; addressCountry: string };
      jobLocationType: "TELECOMMUTE";
      applicantLocationRequirements: { type: "Country"; name: string }[];
    };
    
    return {
      ...baseSchema,
      applicantLocationRequirements: remoteLocation.applicantLocationRequirements.map(loc => ({
        "@type": "Country",
        name: loc.name,
      })),
    };
  }
  
  return baseSchema;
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