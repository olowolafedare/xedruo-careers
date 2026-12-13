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
