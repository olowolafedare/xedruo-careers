/**
 * Localised search-language patterns for country landing pages.
 * These are phrase targets, not measured search-volume or difficulty claims.
 * Country code comes from ISO 3166-1 alpha-2 in the Hireuo countries table.
 */
const phraseByLocale: Record<string, { jobs: string; vacancies: string; openings: string; careers: string }> = {
  en: { jobs: "jobs", vacancies: "job vacancies", openings: "job openings", careers: "careers" },
  fr: { jobs: "emplois", vacancies: "offres d'emploi", openings: "postes à pourvoir", careers: "carrières" },
  es: { jobs: "empleos", vacancies: "ofertas de empleo", openings: "vacantes de trabajo", careers: "carreras profesionales" },
  pt: { jobs: "empregos", vacancies: "vagas de emprego", openings: "oportunidades de trabalho", careers: "carreiras" },
  de: { jobs: "Jobs", vacancies: "Stellenangebote", openings: "offene Stellen", careers: "Karriere" },
  it: { jobs: "lavoro", vacancies: "offerte di lavoro", openings: "posizioni aperte", careers: "carriere" },
  nl: { jobs: "vacatures", vacancies: "vacatures", openings: "openstaande functies", careers: "carrières" },
  ar: { jobs: "وظائف", vacancies: "فرص عمل", openings: "شواغر وظيفية", careers: "مسارات مهنية" },
  hi: { jobs: "नौकरियां", vacancies: "नौकरी की रिक्तियां", openings: "रोजगार के अवसर", careers: "करियर" },
  sw: { jobs: "kazi", vacancies: "nafasi za kazi", openings: "ajira", careers: "kazi na ajira" },
};

const localeByCountry: Record<string, string> = {
  FR:"fr", BE:"fr", SN:"fr", CI:"fr", CM:"fr", CD:"fr", CG:"fr", BF:"fr", ML:"fr", NE:"fr", TD:"fr", GA:"fr", GN:"fr", BJ:"fr", TG:"fr", MG:"fr", HT:"fr", LU:"fr", MC:"fr",
  ES:"es", MX:"es", AR:"es", CO:"es", CL:"es", PE:"es", VE:"es", EC:"es", GT:"es", CU:"es", BO:"es", DO:"es", HN:"es", PY:"es", SV:"es", NI:"es", CR:"es", PA:"es", UY:"es",
  PT:"pt", BR:"pt", AO:"pt", MZ:"pt", CV:"pt", GW:"pt", ST:"pt", TL:"pt",
  DE:"de", AT:"de", CH:"de", LI:"de",
  IT:"it", NL:"nl", SR:"nl",
  SA:"ar", AE:"ar", QA:"ar", KW:"ar", BH:"ar", OM:"ar", JO:"ar", LB:"ar", IQ:"ar", EG:"ar", MA:"ar", DZ:"ar", TN:"ar", LY:"ar", YE:"ar", SD:"ar", PS:"ar",
  IN:"hi", NP:"hi",
  KE:"sw", TZ:"sw", UG:"sw", RW:"sw",
};

const englishOpenings = new Set(["GB","US","CA","AU","NZ","IE","NG","GH","ZA","ZM","ZW","BW","MW","LS","SZ","GM","SL","LR","MU","SC","FJ","PG","WS","TO","VU","GY","BS","BB","BZ","JM","TT","AG","DM","GD","KN","LC","VC"]);

export function getCountryKeywordLanguage(code: string) {
  const normalized = code.toUpperCase();
  if (englishOpenings.has(normalized)) return "en";
  return localeByCountry[normalized] ?? "en";
}

export function getCountryKeywordTargets(code: string, countryName: string) {
  const terms = phraseByLocale[getCountryKeywordLanguage(code)] ?? phraseByLocale.en;
  return {
    primary: `${terms.jobs} in ${countryName}`,
    alternatives: [
      `${terms.vacancies} in ${countryName}`,
      `${terms.openings} in ${countryName}`,
      `${terms.careers} in ${countryName}`,
    ],
    description: `Search current ${terms.jobs} in ${countryName}. Explore ${terms.vacancies}, roles by industry and location, and remote opportunities with clear work-location eligibility.`,
  };
}
