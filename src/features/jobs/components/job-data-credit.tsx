const linkClass = "underline underline-offset-2 hover:text-[#1746D1]";

/** The licence asks for this wherever jobs from Headcount Labs are shown. */
export function JobDataCredit({ source }: { source?: { text: string; link: string | null } | null }) {
  return (
    <p className="text-xs leading-5 text-[#64748B]">
      {source && <>{source.link ? <a href={source.link} target="_blank" rel="noopener noreferrer" className={linkClass}>{source.text}</a> : source.text}{" · "}</>}
      Job data from <a href="https://headcountlabs.com" target="_blank" rel="noopener noreferrer" className={linkClass}>Headcount Labs</a>
      {", licensed under "}<a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer" className={linkClass}>ODbL 1.0</a>
      . Job descriptions belong to their employers. Locations use <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer" className={linkClass}>GeoNames</a>
      {" ("}<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className={linkClass}>CC BY 4.0</a>
      ). Company details include data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className={linkClass}>OpenStreetMap contributors</a>
      {" and "}<a href="https://overturemaps.org/" target="_blank" rel="noopener noreferrer" className={linkClass}>Overture Maps</a>
    </p>
  );
}
