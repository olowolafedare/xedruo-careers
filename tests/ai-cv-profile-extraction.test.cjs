const assert = require("node:assert/strict");
const fs = require("node:fs");
const { test } = require("node:test");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};

const {
  normalizeDateLabel,
  normalizeKeyPart,
  normalizeProfileUrl,
  parseExtractedCvProfile,
  parseExtractedCvProfileDetailed,
  extractJsonObjectText,
  estimateYearsExperience,
} = require("../src/lib/ai/cv-profile-extraction.ts");

test("normalizes inconsistent CV date formats", () => {
  assert.equal(normalizeDateLabel("Jan 2020"), "2020-01");
  assert.equal(normalizeDateLabel("January 2020"), "2020-01");
  assert.equal(normalizeDateLabel("01/2020"), "2020-01");
  assert.equal(normalizeDateLabel("2020/1"), "2020-01");
  assert.equal(normalizeDateLabel("2020-01-15"), "2020-01-15");
  assert.equal(normalizeDateLabel("15 Jan 2020"), "2020-01-15");
  assert.equal(normalizeDateLabel("2020"), "2020");
  assert.equal(normalizeDateLabel("Present"), null);
  assert.equal(normalizeDateLabel(""), null);
});

test("normalizes profile urls and dedupe keys", () => {
  assert.equal(
    normalizeProfileUrl("linkedin.com/in/ada-lovelace"),
    "https://linkedin.com/in/ada-lovelace",
  );
  assert.equal(normalizeProfileUrl("not a url"), null);
  assert.equal(normalizeKeyPart("  Acme, Inc. "), "acme inc");
  assert.equal(normalizeKeyPart("Déjà Vu"), normalizeKeyPart("deja vu"));
});

test("parses a complete structured extraction response", () => {
  const answer = [
    "Here is the JSON:",
    JSON.stringify({
      fullName: "Ada Lovelace",
      headline: "Backend Engineer",
      email: "ada@example.com",
      phone: "+2348000000000",
      country: "Nigeria",
      state: "Lagos",
      city: "Lagos",
      location: null,
      linkedinUrl: "linkedin.com/in/ada",
      githubUrl: null,
      portfolioUrl: null,
      websiteUrl: null,
      otherLinks: [],
      summary: "Backend engineer with distributed systems experience.",
      careerObjective: null,
      specializations: ["Distributed systems"],
      yearsExperience: null,
      workExperience: [
        {
          company: "Acme",
          title: "Senior Engineer",
          employmentType: "Full-time",
          location: "Lagos",
          startDate: "Jan 2021",
          endDate: "Present",
          isCurrent: true,
          responsibilities: "Led API platform",
          achievements: "Cut latency 40%",
          technologies: ["Node.js", "PostgreSQL"],
        },
        {
          company: "Beta Ltd",
          title: "Engineer",
          startDate: "2018",
          endDate: "Dec 2020",
          isCurrent: false,
          responsibilities: null,
          achievements: null,
          technologies: [],
        },
        { title: "Missing company should be dropped" },
      ],
      education: [
        {
          institution: "University of Lagos",
          degree: "BSc",
          qualification: null,
          fieldOfStudy: "Computer Science",
          startDate: "2014",
          endDate: "2018",
          grade: "First Class",
          achievements: null,
        },
      ],
      skills: [
        { name: "Node.js", category: "Technical", proficiency: null, evidence: "Acme role" },
        { name: "Node.js", category: "Technical", proficiency: null, evidence: null },
      ],
      certifications: [
        {
          name: "AWS SA",
          issuer: "Amazon",
          issueDate: "2022-05",
          expirationDate: null,
          credentialId: "ABC123",
          credentialUrl: null,
        },
      ],
      projects: [],
      languages: [{ name: "English", proficiency: "Native" }],
      awards: [],
      activities: [],
    }),
  ].join("\n");

  const profile = parseExtractedCvProfile(answer);
  assert.ok(profile);
  assert.equal(profile.fullName, "Ada Lovelace");
  assert.equal(profile.linkedinUrl, "https://linkedin.com/in/ada");
  assert.equal(profile.workExperience.length, 2);
  assert.equal(profile.workExperience[0].startDate, "2021-01");
  assert.equal(profile.workExperience[0].endDate, null);
  assert.equal(profile.workExperience[0].isCurrent, true);
  assert.equal(profile.workExperience[1].endDate, "2020-12");
  assert.equal(profile.education[0].institution, "University of Lagos");
  // Duplicate skill entries collapse by name+category in the schema list.
  assert.equal(profile.skills.length, 1);
  assert.equal(profile.certifications[0].credentialId, "ABC123");
  assert.ok(estimateYearsExperience(profile.workExperience) >= 5);
});

test("returns null for non-JSON or invalid AI responses", () => {
  assert.equal(parseExtractedCvProfile("I cannot do that."), null);
  assert.equal(parseExtractedCvProfile("{broken json"), null);
  assert.equal(parseExtractedCvProfile("{}")?.workExperience.length, 0);
});

test("handles a fresh-graduate CV with no work experience", () => {
  const profile = parseExtractedCvProfile(
    JSON.stringify({
      fullName: "New Graduate",
      education: [{ institution: "State University", degree: "BSc" }],
      workExperience: [],
    }),
  );
  assert.ok(profile);
  assert.equal(profile.workExperience.length, 0);
  assert.equal(estimateYearsExperience(profile.workExperience), null);
});

test("accepts canonical contract v1 responses including schemaVersion", () => {
  const profile = parseExtractedCvProfile(
    JSON.stringify({
      schemaVersion: "hireuo-cv-extraction/v1",
      fullName: "Ada Lovelace",
      email: null,
      phone: null,
      workExperience: [
        { company: "Acme", title: "Engineer", startDate: "2021-01", endDate: null, isCurrent: true },
        { company: "Beta", title: "Junior", startDate: "2019", endDate: "2020-12", isCurrent: false },
      ],
      education: [
        { institution: "Uni A", degree: "BSc", startDate: "2015", endDate: "2019" },
        { institution: "Uni B", degree: "MSc", startDate: "2019", endDate: "2021" },
      ],
      certifications: [{ name: "AWS SA", issuer: "Amazon", issueDate: "2022-05" }],
      projects: [{ name: "Payments API" }],
    }),
  );
  assert.ok(profile);
  assert.equal(profile.schemaVersion, "hireuo-cv-extraction/v1");
  assert.equal(profile.workExperience.length, 2);
  assert.equal(profile.education.length, 2);
  assert.equal(profile.certifications.length, 1);
  assert.equal(profile.projects.length, 1);
  // Missing phone/email are valid nulls, not failures.
  assert.equal(profile.phone, null);
  assert.equal(profile.email, null);
});

test("normalizes benign type variance instead of rejecting the whole response", () => {
  const profile = parseExtractedCvProfile(
    JSON.stringify({
      schemaVersion: "hireuo-cv-extraction/v1",
      fullName: "Grace Hopper",
      yearsExperience: "9 years",
      workExperience: [
        {
          company: "Navy",
          title: "Rear Admiral",
          startDate: 2014,
          endDate: "Present",
          isCurrent: "yes",
          technologies: "COBOL, Compilers; Flow-Matic",
          responsibilities: ["Led compiler work"],
        },
      ],
      skills: ["COBOL", { name: "Compilers", category: "Technical" }],
      languages: ["English"],
      summary: "x".repeat(6000),
    }),
  );
  assert.ok(profile);
  assert.equal(profile.yearsExperience, 9);
  assert.equal(profile.workExperience[0].isCurrent, true);
  assert.equal(profile.workExperience[0].startDate, "2014");
  assert.deepEqual(profile.workExperience[0].technologies, ["COBOL", "Compilers", "Flow-Matic"]);
  // Array where a text field is expected degrades to null, not a failure.
  assert.equal(profile.workExperience[0].responsibilities, null);
  assert.equal(profile.skills.length, 2);
  assert.equal(profile.languages[0].name, "English");
  // Overlong text is truncated to the contract cap, not a failure.
  assert.equal(profile.summary.length, 4000);
});

test("accepts Markdown-wrapped JSON and ignores unknown extra fields", () => {
  const answer =
    "```json\n" +
    JSON.stringify({
      schemaVersion: "hireuo-cv-extraction/v1",
      fullName: "Alan Turing",
      somethingUnexpected: { nested: true },
      workExperience: [{ company: "Bletchley Park", startDate: "1939", endDate: "1945" }],
    }) +
    "\n```";
  const profile = parseExtractedCvProfile(answer);
  assert.ok(profile);
  assert.equal(profile.fullName, "Alan Turing");
  assert.equal(profile.workExperience.length, 1);
});

test("wraps a single object where an array is expected", () => {
  const profile = parseExtractedCvProfile(
    JSON.stringify({
      fullName: "Single Job",
      workExperience: { company: "OnlyCorp", title: "Dev" },
    }),
  );
  assert.ok(profile);
  assert.equal(profile.workExperience.length, 1);
  assert.equal(profile.workExperience[0].company, "OnlyCorp");
});

test("reports truncated JSON with diagnostics instead of a bare null", () => {
  const result = parseExtractedCvProfileDetailed(
    '{"schemaVersion":"hireuo-cv-extraction/v1","fullName":"Ada","workExperience":[{"company":"Ac',
  );
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics.stage, "json_parse");
  assert.equal(result.diagnostics.truncated, true);
  assert.equal(result.diagnostics.errors[0].code, "truncated_json");
  assert.ok(result.diagnostics.responseLength > 0);
});

test("reports malformed JSON and non-object top levels with field paths", () => {
  const malformed = parseExtractedCvProfileDetailed("{not json at all}");
  assert.equal(malformed.ok, false);
  assert.equal(malformed.diagnostics.stage, "json_parse");

  const arrayTop = parseExtractedCvProfileDetailed("[1,2,3]");
  assert.equal(arrayTop.ok, false);
  assert.equal(arrayTop.diagnostics.stage, "json_parse");
});

test("rejects unsupported schema versions explicitly", () => {
  const result = parseExtractedCvProfileDetailed(
    JSON.stringify({ schemaVersion: "hireuo-cv-extraction/v99", fullName: "Future" }),
  );
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics.stage, "unsupported_schema_version");
  assert.equal(result.diagnostics.schemaVersionReceived, "hireuo-cv-extraction/v99");
  assert.equal(result.diagnostics.errors[0].path, "schemaVersion");
});

test("extracts a balanced JSON object when prose contains braces", () => {
  const { text, truncated } = extractJsonObjectText(
    'Here you go {not json} {"fullName":"Ada","summary":"has } brace"} trailing',
  );
  assert.equal(truncated, false);
  assert.ok(text.includes('"fullName":"Ada"'));
});
