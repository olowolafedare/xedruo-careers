/**
 * The job categories offered across the site.
 *
 * `titlePattern` is a PostgreSQL regular expression (\m = start of a word,
 * \M = end of a word). It places jobs nobody has categorised yet, such as older
 * posts and jobs imported from job feeds, by reading their title.
 */
export type JobCategoryDefinition = {
  name: string;
  slug: string;
  titlePattern: string;
};

export const JOB_CATEGORIES: readonly JobCategoryDefinition[] = [
  { name: "Technology & IT", slug: "technology", titlePattern: String.raw`\m(software|developers?|programmer|devops|data (scientist|engineer|analyst)|full[- ]?stack|front[- ]?end|back[- ]?end|web|mobile app|cloud|cyber ?security|network (engineer|administrator)|system(s)? administrator|qa|it|ict|machine learning|ai engineer)\M` },
  { name: "Accounting & Finance", slug: "finance", titlePattern: String.raw`\m(accountants?|accounting|accounts? (payable|receivable|officer|clerk|assistant)|audit(or|ors|ing)?|financ(e|ial)|bank(er|ing)?|tax|payroll|bookkeep(er|ing)|treasury|credit|investment|cfo)\M` },
  { name: "Healthcare", slug: "healthcare", titlePattern: String.raw`\m(nurs(e|es|ing)|doctors?|physicians?|medical|clinical|pharmac(y|ist|ists)|health ?care|carers?|caregivers?|dentists?|dental|therapists?|surgeons?|laborator(y|ies)|midwi(fe|ves)|support worker)\M` },
  { name: "Engineering", slug: "engineering", titlePattern: String.raw`\m((civil|mechanical|electrical|structural|chemical|process|maintenance|field|project|design|manufacturing|petroleum) engineer(s|ing)?|cad|technicians?)\M` },
  { name: "Education & Training", slug: "education", titlePattern: String.raw`\m(teach(er|ers|ing)|tutors?|lecturers?|professors?|instructors?|trainers?|school|education|academic)\M` },
  { name: "Sales & Marketing", slug: "sales-marketing", titlePattern: String.raw`\m(sales|marketing|marketers?|business development|account (manager|executive)s?|brand|seo|social media|merchandis(er|ing))\M` },
  { name: "Human Resources", slug: "human-resources", titlePattern: String.raw`\m(hr|human resources?|recruit(er|ers|ment|ing)|talent|people (operations|partner|manager))\M` },
  { name: "Administration & Office", slug: "administration", titlePattern: String.raw`\m(admin|administrators?|administrative|receptionists?|secretar(y|ies)|office (manager|assistant)|personal assistant|executive assistant|data entry|clerks?)\M` },
  { name: "Customer Service", slug: "customer-service", titlePattern: String.raw`\m(customer|call cent(er|re)|contact cent(er|re)|help ?desk|client services?|cashiers?)\M` },
  { name: "Operations & Logistics", slug: "operations-logistics", titlePattern: String.raw`\m(operations?|logistics?|supply chain|warehouse|procurement|purchasing|inventory|dispatch(er)?|store ?keeper)\M` },
  { name: "Transport & Driving", slug: "transportation", titlePattern: String.raw`\m(drivers?|driving|riders?|couriers?|delivery|fleet|pilots?|transport(ation)?)\M` },
  { name: "Legal", slug: "legal", titlePattern: String.raw`\m(legal|lawyers?|solicitors?|attorneys?|paralegals?|barristers?|compliance|counsel)\M` },
  { name: "Creative & Design", slug: "creative-design", titlePattern: String.raw`\m((graphic|ui|ux|ui/ux|product|interior|fashion|web) designers?|designers?|creative|illustrators?|animators?|photographers?|video)\M` },
  { name: "Media & Communications", slug: "media-communications", titlePattern: String.raw`\m(journalists?|editors?|writers?|copywriters?|content|public relations|communications?|media)\M` },
  { name: "Hospitality & Tourism", slug: "hospitality-tourism", titlePattern: String.raw`\m(hotels?|chefs?|cooks?|kitchen|restaurants?|waiters?|waitress(es)?|bartenders?|housekeep(er|ers|ing)|hospitality|travel|tourism)\M` },
  { name: "Construction & Real Estate", slug: "construction-real-estate", titlePattern: String.raw`\m(construction|site (manager|supervisor|engineer)|architects?|surveyors?|estate|property|plumb(er|ers|ing)|electricians?|carpenters?|welders?|bricklayers?|painters?)\M` },
  { name: "Manufacturing", slug: "manufacturing", titlePattern: String.raw`\m(manufacturing|production|factory|assembly|machine operators?|machinists?|quality control)\M` },
  { name: "Energy & Utilities", slug: "energy-utilities", titlePattern: String.raw`\m(energy|oil|gas|solar|renewables?|drilling|utilities|power plant)\M` },
  { name: "Agriculture", slug: "agriculture", titlePattern: String.raw`\m(agricultur(e|al)|agronomists?|farm(er|ers|ing)?|livestock|poultry|veterinar(y|ian))\M` },
  { name: "Science & Research", slug: "science-research", titlePattern: String.raw`\m(research(er|ers)?|scientists?|biolog(y|ist)|chemists?|statisticians?)\M` },
  { name: "Government & NGO", slug: "government-public-sector", titlePattern: String.raw`\m(government|public sector|policy|ngo|charity|humanitarian|programme (officer|manager)|social workers?)\M` },
  { name: "Security & Cleaning", slug: "security-cleaning", titlePattern: String.raw`\m(security (guard|officer|supervisor)s?|clean(er|ers|ing)|janitors?|caretakers?)\M` },
];

export function getCategoryTitlePattern(slug: string) {
  return JOB_CATEGORIES.find((category) => category.slug === slug)?.titlePattern ?? null;
}
