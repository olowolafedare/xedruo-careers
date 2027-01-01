"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Search, SlidersHorizontal, X } from "lucide-react";
import type { JobCategoryOption } from "@/src/lib/job-categories-store";

type Option = { value: string; label: string };

const fieldClass =
  "mt-1.5 h-12 w-full min-w-0 rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] px-3 font-normal text-[#0B1B3D] outline-none transition focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-100";
const labelClass = "block min-w-0 text-xs font-semibold text-[#64748B]";

/** One search box. The filters stay folded away until the box is used. */
export default function JobSearchForm({
  values,
  categories,
  workplaceTypes,
  employmentTypes,
  experienceLevels,
  sortOptions,
}: {
  values: { q: string; location: string; workplace: string; category: string; type: string; experience: string; sort: string; applyHere: boolean };
  categories: JobCategoryOption[];
  workplaceTypes: Option[];
  employmentTypes: Option[];
  experienceLevels: Option[];
  sortOptions: Option[];
}) {
  const [open, setOpen] = useState(false);
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const labelOf = (options: Option[], value: string) => options.find((option) => option.value === value)?.label;
  const active = [
    values.location,
    labelOf(workplaceTypes, values.workplace),
    categories.find(({ id }) => id === values.category)?.name,
    labelOf(employmentTypes, values.type),
    labelOf(experienceLevels, values.experience),
    values.applyHere && "Apply on Hireuo",
  ].filter(Boolean);

  function close() {
    setOpen(false);
    openButtonRef.current?.focus();
  }

  return (
    <form
      id="explore-jobs"
      action="/candidate/jobs"
      role="search"
      onKeyDown={(event) => { if (event.key === "Escape" && open) close(); }}
      className="scroll-mt-24 rounded-2xl border border-[#E2E8F0] bg-white p-2 shadow-xs transition has-[input[name=q]:focus]:border-[#1746D1] has-[input[name=q]:focus]:ring-4 has-[input[name=q]:focus]:ring-blue-100"
    >
      <div className="flex items-center gap-1">
        <label className="flex min-w-0 flex-1 items-center gap-3 pl-3">
          <Search size={20} className="shrink-0 text-[#1746D1]" aria-hidden="true" />
          <span className="sr-only">Search jobs</span>
          <input
            name="q"
            type="text"
            enterKeyHint="search"
            maxLength={100}
            defaultValue={values.q}
            onPointerDown={() => setOpen(true)}
            placeholder="Job, skill or company"
            // The whole box shows the focus ring instead.
            style={{ outline: "none" }}
            className="h-12 w-full min-w-0 bg-transparent text-[#0B1B3D] outline-none placeholder:text-[#64748B]"
          />
        </label>
        <button
          ref={openButtonRef}
          type="button"
          aria-expanded={open}
          aria-controls="job-filters"
          aria-label={open ? "Hide search filters" : "Show search filters"}
          onClick={() => setOpen((value) => !value)}
          className="grid size-12 shrink-0 place-items-center rounded-xl text-[#64748B] transition hover:bg-blue-50 hover:text-[#1746D1]"
        >
          {open ? <X size={20} /> : <SlidersHorizontal size={20} />}
        </button>
      </div>

      {!open && active.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-3 pb-2 pt-1 text-xs font-semibold">
          {active.map((label) => <span key={String(label)} className="max-w-full truncate rounded-lg bg-blue-50 px-2.5 py-1.5 text-[#1746D1]">{label}</span>)}
          <Link href="/candidate/jobs" className="px-1 py-1.5 text-[#64748B] underline underline-offset-4 hover:text-[#0B1B3D]">Clear</Link>
        </div>
      )}

      {/* Kept in the form while folded so a new search still applies the filters. */}
      <div id="job-filters" hidden={!open} className="border-t border-[#E2E8F0] p-3 pt-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <label className={`${labelClass} col-span-2 lg:col-span-1`}>Location
            <input name="location" maxLength={100} defaultValue={values.location} placeholder="City, state or country" className={fieldClass} />
          </label>
          <label className={`${labelClass} col-span-2 lg:col-span-1`}>Category
            <select name="category" defaultValue={values.category} className={fieldClass}>
              <option value="">All categories</option>
              {categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className={labelClass}>Work type
            <select name="workplace" defaultValue={values.workplace} className={fieldClass}>
              <option value="">Any</option>
              {workplaceTypes.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className={labelClass}>Job type
            <select name="type" defaultValue={values.type} className={fieldClass}>
              <option value="">Any</option>
              {employmentTypes.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className={`${labelClass} col-span-2 lg:col-span-1`}>Experience level
            <select name="experience" defaultValue={values.experience} className={fieldClass}>
              <option value="">Any</option>
              {experienceLevels.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className={`${labelClass} col-span-2 lg:col-span-1`}>Sort by
            <select name="sort" defaultValue={values.sort} className={fieldClass}>
              {sortOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
        <label className="mt-4 flex min-h-10 cursor-pointer items-center gap-3 text-sm font-semibold text-[#0B1B3D]">
          <input type="checkbox" name="apply" value="hireuo" defaultChecked={values.applyHere} className="size-5 shrink-0 accent-[#1746D1]" />
          Only jobs I can apply for on Hireuo
        </label>
        <div className="mt-4 flex gap-3">
          <button className="flex-1 rounded-xl bg-[#1746D1] px-5 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8] sm:flex-none">Search jobs</button>
          <Link href="/candidate/jobs" className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm font-semibold text-[#64748B] hover:text-[#0B1B3D]">Clear</Link>
        </div>
      </div>
    </form>
  );
}
