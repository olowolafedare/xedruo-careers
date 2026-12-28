const employmentTypeLabels: Record<string, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  internship: "Internship",
  temporary: "Temporary",
  freelance: "Freelance",
};

const workplaceTypeLabels: Record<string, string> = {
  onsite: "On-site",
  remote: "Remote",
  hybrid: "Hybrid",
};

export function formatEmploymentType(type: string | null | undefined) {
  return type ? employmentTypeLabels[type] ?? type : "";
}

export function formatWorkplaceType(type: string | null | undefined) {
  return type ? workplaceTypeLabels[type] ?? type : "";
}

export function formatJobLocation(job: {
  location?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  workplace_type?: string | null;
}) {
  if (job.workplace_type === "remote") return "Remote";

  if (job.location?.trim()) return job.location;

  return (
    [job.city, job.state, job.country].filter(Boolean).join(", ") ||
    (job.workplace_type
      ? formatWorkplaceType(job.workplace_type)
      : "Location not specified")
  );
}

/** The place a job is based, kept apart from how it is worked (remote, on-site). */
export function formatJobPlace(location: string | null | undefined, country?: string | null) {
  return location?.trim() || country?.trim() || "Location not specified";
}

export function formatSalary(
  min: number | null | undefined,
  max: number | null | undefined,
  currency: string | null | undefined,
) {
  // Imported jobs use 0 when the employer gave no figure.
  const from = min || null;
  const to = max || null;
  const amount = (value: number) => `${currency ? `${currency} ` : ""}${value.toLocaleString("en")}`;
  if (from !== null && to !== null) return from === to ? amount(from) : `${amount(from)} – ${amount(to)}`;
  if (from !== null) return `From ${amount(from)}`;
  return to !== null ? `Up to ${amount(to)}` : "Salary not specified";
}
