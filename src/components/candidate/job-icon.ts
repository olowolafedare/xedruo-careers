import {
  BriefcaseBusiness, Calculator, ClipboardList, CodeXml, Cog, Dumbbell, Factory, FlaskConical, GraduationCap, HardHat, Headset,
  HeartPulse, Landmark, Leaf, Megaphone, Newspaper, Palette, Scale, ShieldCheck, Truck, Users, UtensilsCrossed, Warehouse, Zap,
  type LucideIcon,
} from "lucide-react";
import { JOB_CATEGORIES } from "@/src/lib/job-categories";

/** These colours are remapped for dark mode in globals.css. */
export const tints = {
  blue: "bg-blue-100 text-[#1746D1]",
  green: "bg-emerald-100 text-emerald-800",
  amber: "bg-amber-100 text-amber-800",
  purple: "bg-purple-100 text-purple-700",
  grey: "bg-slate-100 text-[#64748B]",
};
export type Tint = keyof typeof tints;

const looks: Record<string, [LucideIcon, Tint]> = {
  technology: [CodeXml, "blue"],
  finance: [Calculator, "blue"],
  healthcare: [HeartPulse, "green"],
  engineering: [Cog, "amber"],
  education: [GraduationCap, "purple"],
  "sales-marketing": [Megaphone, "amber"],
  "human-resources": [Users, "purple"],
  administration: [ClipboardList, "blue"],
  "customer-service": [Headset, "purple"],
  "operations-logistics": [Warehouse, "green"],
  transportation: [Truck, "green"],
  legal: [Scale, "blue"],
  "creative-design": [Palette, "purple"],
  "media-communications": [Newspaper, "blue"],
  "hospitality-tourism": [UtensilsCrossed, "amber"],
  "construction-real-estate": [HardHat, "amber"],
  manufacturing: [Factory, "blue"],
  "energy-utilities": [Zap, "amber"],
  agriculture: [Leaf, "green"],
  "science-research": [FlaskConical, "green"],
  "government-public-sector": [Landmark, "blue"],
  "security-cleaning": [ShieldCheck, "green"],
};

const fitness = /\b(body ?build(er|ers|ing)|gym|fitness|personal trainers?|sports?|athletes?)\b/i;
// The patterns are written for PostgreSQL, where \m and \M mark the edges of a word.
const patterns = JOB_CATEGORIES.map(({ slug, titlePattern }) => ({ slug, pattern: new RegExp(titlePattern.replace(/\\[mM]/g, "\\b"), "i") }));

/** The icon and colour that suit a job, read from its title. */
export function getJobLook(title: string): [LucideIcon, Tint] {
  if (fitness.test(title)) return [Dumbbell, "purple"];
  const match = patterns.find(({ pattern }) => pattern.test(title));
  return (match && looks[match.slug]) ?? [BriefcaseBusiness, "blue"];
}
