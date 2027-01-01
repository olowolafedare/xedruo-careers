export interface JobPostingSchema {
  "@context": "https://schema.org";
  "@type": "JobPosting";
  title: string;
  description: string;
  identifier: {
    "@type": "PropertyValue";
    name: string;
    value: string;
  };
  datePosted: string;
  validThrough?: string;
  directApply?: boolean;
  employmentType: "FULL_TIME" | "PART_TIME" | "CONTRACTOR" | "TEMPORARY" | "INTERN" | "OTHER";
  hiringOrganization: {
    "@type": "Organization";
    name: string;
    url?: string;
    logo?: string;
  };
  jobLocation: {
    "@type": "Place";
    address: {
      "@type": "PostalAddress";
      streetAddress?: string;
      addressLocality?: string;
      addressRegion?: string;
      addressCountry: string;
      postalCode?: string;
    };
  } | {
    "@type": "Place";
    address: {
      "@type": "PostalAddress";
      addressCountry: string;
    };
  };
  jobLocationType?: "TELECOMMUTE";
  applicantLocationRequirements?: Array<{
    "@type": "Country";
    name: string;
  }>;
}

export interface ItemListSchema {
  "@context": "https://schema.org";
  "@type": "ItemList";
  itemListElement: Array<{
    "@type": "ListItem";
    position: number;
    url: string;
    name: string;
  }>;
}

export interface BreadcrumbSchema {
  "@context": "https://schema.org";
  "@type": "BreadcrumbList";
  itemListElement: Array<{
    "@type": "ListItem";
    position: number;
    name: string;
    item: string;
  }>;
}