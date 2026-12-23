/**
 * Localised search-language patterns for country landing pages.
 * These are phrase targets, not measured search-volume or difficulty claims.
 */
type Terms = { jobs: string; vacancies: string; openings: string; careers: string };
const phraseByLocale: Record<string, Terms> = {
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
  DE:"de", AT:"de", CH:"de", LI:"de", IT:"it", NL:"nl", SR:"nl",
  SA:"ar", AE:"ar", QA:"ar", KW:"ar", BH:"ar", OM:"ar", JO:"ar", LB:"ar", IQ:"ar", EG:"ar", MA:"ar", DZ:"ar", TN:"ar", LY:"ar", YE:"ar", SD:"ar", PS:"ar",
  IN:"hi", NP:"hi", KE:"sw", TZ:"sw", UG:"sw", RW:"sw",
};
const englishMarkets = new Set(["GB","US","CA","AU","NZ","IE","NG","GH","ZA","ZM","ZW","BW","MW","LS","SZ","GM","SL","LR","MU","SC","FJ","PG","WS","TO","VU","GY","BS","BB","BZ","JM","TT","AG","DM","GD","KN","LC","VC"]);
const preposition: Record<string, string> = { en: "in", fr: "en", es: "en", pt: "em", de: "in", it: "in", nl: "in", ar: "في", hi: "में", sw: "nchini" };

export function getCountryKeywordLanguage(code: string) {
  const normalized = code.toUpperCase();
  return englishMarkets.has(normalized) ? "en" : (localeByCountry[normalized] ?? "en");
}

export function getCountryKeywordTargets(code: string, fallbackCountryName: string) {
  const normalized = code.toUpperCase();
  const language = getCountryKeywordLanguage(normalized);
  const terms = phraseByLocale[language] ?? phraseByLocale.en;
  const localCountryName = new Intl.DisplayNames([language], { type: "region" }).of(normalized) ?? fallbackCountryName;
  const countryPhrase = language === "en"
    ? `in ${fallbackCountryName}`
    : `${preposition[language] ?? "in"} ${localCountryName}`;
  const primary = `${terms.jobs} ${countryPhrase}`;
  const alternatives = [
    `${terms.vacancies} ${countryPhrase}`,
    `${terms.openings} ${countryPhrase}`,
    `${terms.careers} ${countryPhrase}`,
  ];
  return {
    primary,
    alternatives,
    description: `Search current ${terms.jobs} ${countryPhrase}. Explore ${terms.vacancies}, roles by industry and location, and remote opportunities with clear work-location eligibility.`,
  };
}
