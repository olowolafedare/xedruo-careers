import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { url } = body;

    if (!url) {
      return NextResponse.json({ error: "URL is required" }, { status: 400 });
    }

    // Validate URL
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
    }

    // Only allow HTTP/HTTPS
    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
      return NextResponse.json({ error: "Only HTTP/HTTPS URLs are allowed" }, { status: 400 });
    }

    // Fetch the page content
    let html: string;
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (compatible; XedruoCareerBot/1.0; +https://xedruocareer.com/bot)",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
        // Timeout after 10 seconds
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        return NextResponse.json(
          { error: `Failed to fetch URL: ${response.status} ${response.statusText}` },
          { status: 400 }
        );
      }

      html = await response.text();
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        return NextResponse.json({ error: "Request timed out" }, { status: 408 });
      }
      return NextResponse.json({ error: "Failed to fetch URL" }, { status: 400 });
    }

    // Extract job details from HTML
    const extracted = extractJobFromHtml(html, url);

    return NextResponse.json({ data: extracted });
  } catch (error) {
    console.error("Error extracting job from URL:", error);
    return NextResponse.json({ error: "Failed to extract job details" }, { status: 500 });
  }
}

function extractJobFromHtml(html: string, sourceUrl: string): Record<string, string> {
  const data: Record<string, string> = { sourceReference: sourceUrl };

  // Remove scripts and styles
  const cleanHtml = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");

  // Try to extract from JSON-LD structured data first
  const jsonLdMatches = cleanHtml.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  if (jsonLdMatches) {
    for (const match of jsonLdMatches) {
      const jsonContent = match.replace(/<\/?script[^>]*>/gi, "").trim();
      try {
        const parsed = JSON.parse(jsonContent);
        const jobs = Array.isArray(parsed) ? parsed : [parsed];
        for (const job of jobs) {
          if (job["@type"] === "JobPosting" || job["@type"] === "JobPosting") {
            if (job.title) data.title = job.title;
            if (job.hiringOrganization?.name) data.companyName = job.hiringOrganization.name;
            if (job.hiringOrganization?.url) data.companyWebsite = job.hiringOrganization.url;
            if (job.description) data.description = stripHtml(job.description);
            if (job.jobLocation?.address?.addressLocality) data.location = job.jobLocation.address.addressLocality;
            if (job.jobLocation?.address?.addressCountry) data.location = (data.location ? data.location + ", " : "") + job.jobLocation.address.addressCountry;
            if (job.employmentType) data.employmentType = Array.isArray(job.employmentType) ? job.employmentType[0] : job.employmentType;
            if (job.workplaceType) data.workplaceType = job.workplaceType;
            if (job.baseSalary?.value?.minValue) data.salaryMin = String(job.baseSalary.value.minValue);
            if (job.baseSalary?.value?.maxValue) data.salaryMax = String(job.baseSalary.value.maxValue);
            if (job.baseSalary?.value?.currency) data.salaryCurrency = job.baseSalary.value.currency;
            if (job.experienceRequirements) data.experienceLevel = job.experienceRequirements;
            if (job.applicationUrl) data.applicationUrl = job.applicationUrl;
            break;
          }
        }
      } catch {
        // Ignore JSON parse errors
      }
    }
  }

  // Try meta tags
  const metaPatterns = [
    { pattern: /<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i, key: "title" },
    { pattern: /<meta[^>]*name=["']title["'][^>]*content=["']([^"']+)["']/i, key: "title" },
    { pattern: /<meta[^>]*property=["']og:site_name["'][^>]*content=["']([^"']+)["']/i, key: "companyName" },
    { pattern: /<meta[^>]*name=["']author["'][^>]*content=["']([^"']+)["']/i, key: "companyName" },
    { pattern: /<meta[^>]*property=["']og:url["'][^>]*content=["']([^"']+)["']/i, key: "companyWebsite" },
    { pattern: /<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i, key: "description" },
    { pattern: /<meta[^>]*property=["']og:description["'][^>]*content=["']([^"']+)["']/i, key: "description" },
  ];

  for (const { pattern, key } of metaPatterns) {
    const match = cleanHtml.match(pattern);
    if (match && match[1] && !data[key]) {
      data[key] = decodeHtmlEntities(match[1]);
    }
  }

  // Try to find job title in h1 or h2
  if (!data.title) {
    const h1Match = cleanHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (h1Match) data.title = stripHtml(h1Match[1]).trim();
  }

  // Try to find company name
  if (!data.companyName) {
    const companyPatterns = [
      /<meta[^>]*property=["']og:site_name["'][^>]*content=["']([^"']+)["']/i,
      /<a[^>]*class=["'][^"']*company[^"']*["'][^>]*>([\s\S]*?)<\/a>/i,
      /<span[^>]*class=["'][^"']*company[^"']*["'][^>]*>([\s\S]*?)<\/span>/i,
    ];
    for (const pattern of companyPatterns) {
      const match = cleanHtml.match(pattern);
      if (match && match[1]) {
        data.companyName = stripHtml(match[1]).trim();
        break;
      }
    }
  }

  // Extract text content for pattern matching
  const textContent = stripHtml(cleanHtml);

  // Common job posting patterns in text
  const patterns = {
    title: [
      /(?:job\s*title|position|role|vacancy)[:\-]\s*([^\n]+)/i,
      /^([A-Z][A-Za-z\s]+(?:Engineer|Developer|Manager|Analyst|Designer|Specialist|Coordinator|Officer|Executive|Director|Head|Lead|Consultant|Architect))\s*[-–|]/im,
    ],
    companyName: [
      /(?:company|organization|employer|firm)[:\-]\s*([^\n]+)/i,
      /(?:at|@)\s+([A-Z][A-Za-z\s&.]+(?:Inc|Ltd|LLC|Corp|Company|Group|Technologies|Systems|Solutions|Services)?)/i,
    ],
    companyWebsite: [
      /(?:website|site|url)[:\-]\s*(https?:\/\/[^\s]+)/i,
    ],
    companyEmail: [
      /(?:email|e-mail)[:\-]\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i,
      /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/,
    ],
    companyPhone: [
      /(?:phone|tel|telephone|mobile|call|whatsapp)[:\-]\s*([+\d\s\-\(\)]{7,})/i,
    ],
    description: [
      /(?:description|about\s*(?:the\s*)?(?:role|job|position)|job\s*description)[:\-]\s*([\s\S]{20,1000}?)(?:\n\s*(?:requirements?|responsibilities?|qualifications?|skills?|experience|location|salary|apply|contact)|\n\s*$)/i,
    ],
    requirements: [
      /(?:requirements?|qualifications?|skills?|what\s*you\s*need|must\s*have)[:\-]\s*([\s\S]{20,1000}?)(?:\n\s*(?:responsibilities?|description|benefits?|location|salary|apply|contact)|\n\s*$)/i,
    ],
    responsibilities: [
      /(?:responsibilities?|duties?|what\s*you\s*will\s*do|role\s*includes?)[:\-]\s*([\s\S]{20,1000}?)(?:\n\s*(?:requirements?|qualifications?|benefits?|location|salary|apply|contact)|\n\s*$)/i,
    ],
    location: [
      /(?:location|based\s*in|office\s*in|work\s*location)[:\-]\s*([^\n]+)/i,
    ],
    employmentType: [
      /(?:employment\s*type|job\s*type|contract\s*type|work\s*type)[:\-]\s*(full.?time|part.?time|contract|temporary|internship|freelance)/i,
    ],
    workplaceType: [
      /(?:work\s*(?:place|arrangement|mode)|remote|hybrid|onsite|on.?site)[:\-]\s*(remote|hybrid|onsite|on.?site)/i,
    ],
    salaryMin: [
      /(?:salary|compensation|pay|remuneration)[:\-]\s*([₦$£€]\s*[\d,]+(?:\s*[-–]\s*[₦$£€]\s*[\d,]+)?)/i,
      /(?:from|minimum|min)[:\-]\s*([₦$£€]\s*[\d,]+)/i,
    ],
    salaryMax: [
      /(?:salary|compensation|pay|remuneration)[:\-]\s*[₦$£€]\s*[\d,]+\s*[-–]\s*([₦$£€]\s*[\d,]+)/i,
      /(?:up\s*to|maximum|max)[:\-]\s*([₦$£€]\s*[\d,]+)/i,
    ],
    salaryCurrency: [
      /([₦$£€])\s*[\d,]+/,
    ],
    experienceLevel: [
      /(?:experience|seniority|level)[:\-]\s*(entry|junior|mid|senior|lead|executive)/i,
      /(?:years?\s*of\s*experience|yoe)[:\-]\s*(\d+)/i,
    ],
    applicationUrl: [
      /(?:apply|application)[:\-]\s*(https?:\/\/[^\s]+)/i,
      /(?:link|url)[:\-]\s*(https?:\/\/[^\s]+)/i,
    ],
    applicationEmail: [
      /(?:send\s*(?:cv|resume|application)|apply\s*via\s*email|email\s*(?:to|:))[:\-]\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i,
    ],
    contactName: [
      /(?:contact|recruiter|hr|hiring\s*manager)[:\-]\s*([A-Z][a-z]+\s+[A-Z][a-z]+)/i,
    ],
    contactEmail: [
      /(?:contact\s*email|hr\s*email|recruiter\s*email)[:\-]\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i,
    ],
    contactPhone: [
      /(?:contact\s*(?:phone|number)|call\s*us)[:\-]\s*([+\d\s\-\(\)]{7,})/i,
    ],
  };

  for (const [key, patternList] of Object.entries(patterns)) {
    if (data[key]) continue; // Skip if already found from structured data
    for (const pattern of patternList) {
      const match = textContent.match(pattern);
      if (match && match[1]) {
        data[key] = match[1].trim();
        break;
      }
    }
  }

  // Post-process salary
  if (data.salaryMin && data.salaryMin.includes("–")) {
    const parts = data.salaryMin.split("–");
    data.salaryMin = parts[0].trim();
    data.salaryMax = parts[1].trim();
  }

  // Determine currency
  if (data.salaryMin?.includes("₦")) data.salaryCurrency = "NGN";
  else if (data.salaryMin?.includes("$")) data.salaryCurrency = "USD";
  else if (data.salaryMin?.includes("£")) data.salaryCurrency = "GBP";
  else if (data.salaryMin?.includes("€")) data.salaryCurrency = "EUR";

  // Map experience level from years
  if (data.experienceLevel && /^\d+$/.test(data.experienceLevel)) {
    const years = parseInt(data.experienceLevel);
    if (years <= 1) data.experienceLevel = "entry";
    else if (years <= 3) data.experienceLevel = "junior";
    else if (years <= 5) data.experienceLevel = "mid";
    else if (years <= 8) data.experienceLevel = "senior";
    else if (years <= 12) data.experienceLevel = "lead";
    else data.experienceLevel = "executive";
  }

  return data;
}

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&/g, "&")
    .replace(/</g, "<")
    .replace(/>/g, ">")
    .replace(/"/g, '"')
    .replace(/'/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&/g, "&")
    .replace(/</g, "<")
    .replace(/>/g, ">")
    .replace(/"/g, '"')
    .replace(/'/g, "'")
    .replace(/&nbsp;/g, " ");
}