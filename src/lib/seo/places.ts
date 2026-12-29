/**
 * Works out the country and city of a job. Employers type the location by hand
 * ("Aba", "Lekki, Lagos"), so the country is often left out. Nothing is guessed:
 * a place that isn't recognised gives null.
 */
export type CountryOption = { code: string; name: string; slug: string };
export type JobPlace = { countryCode: string; city: { name: string; slug: string } | null };

const NIGERIAN_STATES = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta State", "Ebonyi", "Edo", "Ekiti",
  "Enugu", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger State", "Ogun", "Ondo",
  "Osun", "Oyo", "Plateau State", "Rivers State", "Sokoto", "Taraba", "Yobe", "Zamfara", "FCT",
];
/** Areas of a city are listed with the city that people search for. */
const NIGERIAN_CITIES: [city: string, ...areas: string[]][] = [
  ["Lagos", "Ikeja", "Lekki", "Victoria Island", "Ikoyi", "Yaba", "Surulere", "Ikorodu", "Ajah", "Apapa", "Epe", "Badagry", "Oshodi", "Agege", "Festac"],
  ["Abuja", "Garki", "Wuse", "Maitama", "Asokoro", "Gwarinpa", "Kubwa"],
  ["Port Harcourt"], ["Ibadan"], ["Kano"], ["Kaduna"], ["Enugu"], ["Benin City"], ["Aba"], ["Umuahia"], ["Owerri"], ["Onitsha"], ["Nnewi"],
  ["Awka"], ["Asaba"], ["Warri"], ["Uyo"], ["Calabar"], ["Abeokuta"], ["Ota"], ["Ilorin"], ["Jos"], ["Akure"], ["Ado Ekiti"], ["Osogbo"], ["Ile-Ife"],
  ["Abakaliki"], ["Makurdi"], ["Lokoja"], ["Minna"], ["Maiduguri"], ["Bauchi"], ["Sokoto"], ["Yola"], ["Zaria"], ["Lafia"], ["Yenagoa"], ["Gombe"], ["Katsina"],
];
const ALIASES: Record<string, string[]> = { GB: ["UK", "England", "Scotland", "Wales", "Great Britain"], US: ["USA", "United States of America"], AE: ["UAE"] };

let countryCodes: Map<string, string> | undefined;
/** The code of any country in the world, from its English name. */
function getCodeOfCountry(name: string) {
  if (!countryCodes) {
    countryCodes = new Map();
    const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
    for (let first = 65; first <= 90; first++) {
      for (let second = 65; second <= 90; second++) {
        const code = String.fromCharCode(first, second);
        // UK, EU and the like are not country codes.
        if (["UK", "EU", "EZ", "UN", "QO", "XA", "XB"].includes(code)) continue;
        const name = names.of(code);
        if (name && !countryCodes.has(toSlug(name))) countryCodes.set(toSlug(name), code);
      }
    }
  }
  return countryCodes.get(toSlug(name));
}

export function toSlug(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** True when the text holds the name as whole words. */
function names(text: string, name: string) {
  return ` ${toSlug(text).replaceAll("-", " ")} `.includes(` ${toSlug(name).replaceAll("-", " ")} `);
}

function findNigerianCity(text: string) {
  return NIGERIAN_CITIES.find(([city]) => names(text, city)) ?? NIGERIAN_CITIES.find((places) => places.some((place) => names(text, place)));
}

export function resolvePlace(
  job: { countryCode?: string | null; location?: string | null; currency?: string | null },
  countries: CountryOption[],
): JobPlace | null {
  const text = job.location?.trim() ?? "";
  const parts = text.split(",").map((part) => part.trim()).filter(Boolean);
  const named = countries.find(({ code, name }) => [name, ...(ALIASES[code] ?? [])].some((option) => names(parts.at(-1) ?? "", option)));
  const nigerianCity = findNigerianCity(text);
  const isNigerian = Boolean(nigerianCity) || NIGERIAN_STATES.some((state) => names(text, state)) || names(text, "Nigeria");

  const countryCode = job.countryCode?.toUpperCase()
    || named?.code.toUpperCase()
    || getCodeOfCountry(parts.at(-1) ?? "")
    || (isNigerian ? "NG" : null)
    // The naira is only used in Nigeria. This is a hint for a job with no place at all, such as a remote one.
    || (!text && job.currency?.toUpperCase() === "NGN" ? "NG" : null);
  if (!countryCode) return null;

  if (countryCode === "NG") {
    return { countryCode, city: nigerianCity ? { name: nigerianCity[0], slug: toSlug(nigerianCity[0]) } : null };
  }
  // "Chicago, United States": the part before the country is the city.
  const first = parts.length > 1 && parts[0].length <= 60 && !/\d|remote|hybrid/i.test(parts[0]) ? parts[0] : null;
  const slug = first ? toSlug(first) : "";
  return { countryCode, city: first && slug ? { name: first, slug } : null };
}
