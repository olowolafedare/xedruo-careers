"use client";

import Link from "next/link";
import CompatibilityBadge from "@/src/components/shared/compatibility-badge";

export interface JobCardProps {
  id: string;
  slug: string;
  title: string;
  companyName: string | null;
  companyLogo?: string | null;
  location: string | null;
  workplaceType?: string | null;
  employmentType?: string | null;
  experienceLevel?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  createdAt: Date | string;
  sourceCountry?: string | null;
  providerId?: string | null;
  compatibilityScore?: number | null;
  compatibilityError?: string | null;
  onApply?: () => void;
  applied?: boolean;
  applicationStatus?: string | null;
  saved?: boolean;
  onSave?: () => void;
  compact?: boolean;
  detailHref?: string;
  returnTo?: string;
}

function formatSalary(
  min: number | null,
  max: number | null,
  currency: string | null,
) {
  if (min === null && max === null) return "Salary not specified";
  const amount = (value: number) =>
    `${currency ? `${currency} ` : ""}${value.toLocaleString()}`;
  if (min !== null && max !== null) return `${amount(min)} – ${amount(max)}`;
  return min !== null ? `From ${amount(min)}` : `Up to ${amount(max!)}`;
}

export default function JobCard(props: JobCardProps) {
  const {
    id,
    slug,
    title,
    companyName,
    companyLogo,
    location,
    workplaceType,
    employmentType,
    experienceLevel,
    salaryMin,
    salaryMax,
    salaryCurrency,
    createdAt,
    sourceCountry,
    providerId,
    compatibilityScore,
    compatibilityError,
    applied = false,
    applicationStatus,
    saved,
    onSave,
    compact = false,
    detailHref,
    onApply,
    returnTo,
  } = props;

  const href = detailHref ?? `/jobs/${slug}`;

  return (
    <article
      key={id}
      className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md sm:p-6"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row">
        <Link href={href} className="min-w-0 flex-1" passHref>
          <div className="flex items-start gap-3.5">
            {companyLogo ? (
              <img
                src={companyLogo}
                alt={`${companyName || "Employer"} logo`}
                className="size-11 shrink-0 rounded-full object-cover border border-[#E2E8F0]"
              />
            ) : (
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#1746D1]">
                <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 12a9 9 0 0 1-9 9m9-9a9 9 0 0 0-9-9m9 9H3m9 9a9 9 0 0 1-9-9m9 9c16.5 0-30-13.5-30-30s13.5-30 30-30M12 15v4m0 0h.01M21 12a9 9 0 0 1-9 9m9-9a9 9 0 0 0-9-9m9 9H3m9 9a9 9 0 0 1-9-9m9 9c16.5 0-30-13.5-30-30s13.5-30 30-30" />
                </svg>
              </span>
            )}
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-[#0B1B3D] hover:text-[#1746D1]">
                  {title}
                </h2>
                <div className="mt-1 flex items-center gap-2">
                  <p className="text-sm font-medium text-[#64748B]">
                    {companyName || "Company not disclosed"}
                  </p>
                  <CompatibilityBadge
                    score={compatibilityScore ?? null}
                    error={compatibilityError ?? null}
                  />
                </div>
              </div>
          </div>
          <p className="mt-4 line-clamp-2 text-sm leading-6 text-[#475569]">
            &nbsp;
          </p>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#94A3B8]">
            <span className="inline-flex items-center gap-1">
              <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M17.5 1v-2a1 1 0 0 0-1-1H13a1 1 0 0 0-1 1v3.177M5 19.141l-.013-.028c-.556-1.218-1.263-2.229-2.01-2.887-.64-.562-1.371-1.01-2.124-1.303a4.21 4.21 0 0 0-2.072-.495l-.162-.024a1 1 0 0 0-1.13.826l-.013.15c-.012.42-.017.834.03 1.239A6 6 0 0 0 2.862 20c-.239.35-.37.797-.317 1.206a1 1 0 0 0 .826 1.13l.162.024a6 6 0 0 0 3.604 1.328c.948.03 1.893-.172 2.621-.75l.122-.097a2 2 0 0 1 1.32-.482l.17-.068a1 1 0 0 0 .905-.373l.153-.108a2 2 0 0 1 1.062-.619l.145-.09c.823-.575 1.439-1.373 1.815-2.273.051-.118.074-.239.074-.36v-.01zm4.617-1.964c.265-.423.414-.899.414-1.399a2 2 0 0 0-.506-1.338c-.363-.499-.899-.887-1.527-1.068a3.2 3.2 0 0 0-.872-.226l-.061-.014c-.306-.06-.62-.11-.932-.11a3 3 0 0 0-1.042.21l-.163.049a1 1 0 0 0-.571.336l-.101.074a1 1 0 0 0-.328.501l-.017.103c-.024.137-.035.274-.035.416a1 1 0 0 0 .077.29l.017.102a1 1 0 0 0 .328.5l.101.074a1 1 0 0 0 .571.336l.163.05a3 3 0 0 0 1.042.21l.218.026a3 3 0 0 0 1.028-.265l.166-.097c.494-.274.87-.735 1.083-1.275.025-.066.045-.132.045-.198v-.01zm-7.21 1.406c.053.116.121.224.194.322a1 1 0 0 0 .531.271l.101.019a1 1 0 0 0 .6-.261l.01-.007a1 1 0 0 0 .265-.598l-.001-.054c-.011-.138-.024-.274-.024-.416a1 1 0 0 1 .077-.29l.017-.103a1 1 0 0 0 .328-.5l.101-.074a1 1 0 0 1 .571-.336l.163-.05c.242-.072.487-.108.727-.108a3 3 0 0 1 1.042-.21l.163-.049a1 1 0 0 0 .571-.336l.101-.074a1 1 0 0 0 .328-.5l.017-.102c.024-.137.035-.274.035-.416a1 1 0 0 0-.077-.29l-.017-.102a1 1 0 0 0-.328-.5l-.101-.074a1 1 0 0 0-.571-.336l-.163-.05a3 3 0 0 0-1.042-.21l-.218-.026a3 3 0 0 0-1.028.265l-.166.097c-.494.274-.87.735-1.083 1.275-.025.066-.045.132-.045.198v.01zm6.449-1.407c.265-.423.414-.899.414-1.399a2 2 0 0 0-.506-1.338c-.363-.499-.899-.887-1.527-1.068a3.2 3.2 0 0 0-.872-.226l-.061-.014c-.306-.06-.62-.11-.932-.11a3 3 0 0 0-1.042.21l-.163.049a1 1 0 0 0-.571.336l-.101.074a1 1 0 0 0-.328.501l-.017.103c-.024.137-.035.274-.035.416a1 1 0 0 0 .077.29l.017.102a1 1 0 0 0 .328.5l.101.074a1 1 0 0 0 .571.336l.163.05a3 3 0 0 0 1.042.21l.218.026a3 3 0 0 0 1.028-.265l.166-.097c.494-.274.87-.735 1.083-1.275.025-.066.045-.132.045-.198v-.01zm-7.21 1.406c.053.116.121.224.194.322a1 1 0 0 0 .531.271l.101.019a1 1 0 0 0 .6-.261l.01-.007a1 1 0 0 0 .265-.598l-.001-.054c-.011-.138-.024-.274-.024-.416a1 1 0 0 1 .077-.29l.017-.103a1 1 0 0 0 .328-.5l.101-.074a1 1 0 0 1 .571-.336l.163-.05c.242-.072.487-.108.727-.108a3 3 0 0 1 1.042-.21l.163-.049a1 1 0 0 0 .571-.336l.101-.074a1 1 0 0 0 .328-.5l.017-.102c.024-.137.035-.274.035-.416a1 1 0 0 0-.077-.29l-.017-.102a1 1 0 0 0-.328-.5l-.101-.074a1 1 0 0 0-.571-.336l-.163-.05a3 3 0 0 0-1.042-.21l-.218-.026a3 3 0 0 0-1.028.265l-.166.097c-.494.274-.87.735-1.083 1.275-.025.066-.045.132-.045.198v.01z" />
              </svg>
              {location}
            </span>
            {employmentType && <span>{employmentType.replaceAll("_", " ")}</span>}
            {workplaceType && <span>{workplaceType}</span>}
            {experienceLevel && <span>{experienceLevel} level</span>}
            <span>{formatSalary(salaryMin ?? null, salaryMax ?? null, salaryCurrency ?? null)}</span>
            <span>
              Posted{" "}
              {new Date(createdAt).toLocaleDateString("en", {
                dateStyle: "medium",
              })}
            </span>
            {sourceCountry && providerId && (
              <span className="break-words inline-flex items-center gap-1 text-[11px] font-semibold text-[#1746D1] uppercase tracking-wider">
                {sourceCountry}
              </span>
            )}
          </div>
        </Link>
        {compact ? (
          <div className="flex shrink-0 flex-row gap-2 sm:w-40 sm:flex-col">
            {applicationStatus ? (
              <Link
                href="/candidate/applications"
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-center text-sm font-semibold text-emerald-800"
              >
                {applicationStatus === "submitted" ? "Applied" : applicationStatus.replaceAll("_", " ")}
              </Link>
            ) : (
              <Link
                href={href}
                className="rounded-xl bg-[#1746D1] px-4 py-2.5 text-center text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8]"
              >
                View and apply
              </Link>
            )}
            {saved !== undefined && onSave && (
              <button
                onClick={() => void onSave()}
                className={`rounded-xl px-3 py-2.5 text-sm font-bold shadow-xs transition ${saved ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-[#F8FAFF] text-[#64748B] border border-[#E2E8F0] hover:bg-[#1746D1] hover:text-white"}`}
              >
                {saved ? "Saved" : "Save"}
              </button>
            )}
          </div>
        ) : (
          <div className="flex shrink-0 flex-row gap-2 sm:w-40 sm:flex-col">
            {applied ? (
              <Link
                href="/candidate/applications"
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-center text-sm font-semibold text-emerald-800"
              >
                Applied
              </Link>
            ) : (
              <button
                onClick={() => void onApply?.()}
                className="rounded-xl bg-[#1746D1] px-4 py-2.5 text-center text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8]"
              >
                Apply
              </button>
            )}
            {saved !== undefined && onSave && (
              <button
                onClick={() => void onSave()}
                className={`rounded-xl px-3 py-2.5 text-sm font-bold shadow-xs transition ${saved ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-[#F8FAFF] text-[#64748B] border border-[#E2E8F0] hover:bg-[#1746D1] hover:text-white"}`}
              >
                {saved ? "Saved" : "Save"}
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
