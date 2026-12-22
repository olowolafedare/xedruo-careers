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

// Pure functions from job-matching-service (no DB dependency)
const {
  buildCandidateProfileFromCv,
  buildJobInput,
  scoreColor,
} = require("../src/lib/ai/job-matching-pure.ts");

// CompatibilityBadge score color logic is imported from job-matching-pure

test("buildCandidateProfileFromCv maps CV extraction fields", () => {
  const cv = {
    fullName: "Ada Lovelace",
    headline: "Engineer",
    summary: "Backend engineer",
    yearsExperience: 5,
    skills: [{ name: "TypeScript", category: "Programming Languages", proficiency: null }],
    workExperience: [{ title: "Engineer", company: "Acme", responsibilities: "Built APIs" }],
    education: [{ degree: "BSc", institution: "Uni", fieldOfStudy: "CS" }],
    certifications: [{ name: "AWS" }],
  };
  const profile = buildCandidateProfileFromCv({ cvExtraction: cv });
  assert.equal(profile.fullName, "Ada Lovelace");
  assert.equal(profile.headline, "Engineer");
  assert.equal(profile.summary, "Backend engineer");
  assert.equal(profile.yearsExperience, 5);
  assert.deepEqual(profile.skills, [{ name: "TypeScript", category: "Programming Languages", proficiency: null }]);
  assert.deepEqual(profile.workExperience, [{ title: "Engineer", company: "Acme", responsibilities: "Built APIs" }]);
  assert.deepEqual(profile.education, [{ degree: "BSc", institution: "Uni", fieldOfStudy: "CS" }]);
  assert.deepEqual(profile.certifications, [{ name: "AWS" }]);
});

test("buildCandidateProfileFromCv profile overrides CV", () => {
  const cv = { fullName: "CV Name", yearsExperience: 1, skills: [] };
  const profile = buildCandidateProfileFromCv({
    cvExtraction: cv,
    profile: { fullName: "Profile Name", yearsExperience: 10 },
  });
  assert.equal(profile.fullName, "Profile Name");
  assert.equal(profile.yearsExperience, 10);
});

test("buildCandidateProfileFromCv handles missing CV fields", () => {
  const profile = buildCandidateProfileFromCv({ cvExtraction: {} });
  assert.equal(profile.fullName, null);
  assert.equal(profile.headline, null);
  assert.equal(profile.summary, null);
  assert.equal(profile.yearsExperience, null);
  assert.deepEqual(profile.skills, []);
  assert.deepEqual(profile.workExperience, []);
  assert.deepEqual(profile.education, []);
  assert.deepEqual(profile.certifications, []);
});

test("buildCandidateProfileFromCv passes through explicit sections", () => {
  const profile = buildCandidateProfileFromCv({
    cvExtraction: { fullName: "CV Name", skills: [{ name: "Old", category: null, proficiency: null }] },
    skills: [{ name: "New", category: "Technical", proficiency: "Expert" }],
    workExperience: [{ title: "Lead", company: "Co", responsibilities: null }],
    education: [{ degree: "MSc", institution: "Uni", fieldOfStudy: null }],
    certifications: [{ name: "Cert" }],
  });
  assert.deepEqual(profile.skills, [{ name: "New", category: "Technical", proficiency: "Expert" }]);
  assert.deepEqual(profile.workExperience, [{ title: "Lead", company: "Co", responsibilities: null }]);
  assert.deepEqual(profile.education, [{ degree: "MSc", institution: "Uni", fieldOfStudy: null }]);
  assert.deepEqual(profile.certifications, [{ name: "Cert" }]);
});

test("buildJobInput maps all job fields", () => {
  const job = {
    id: "job-1",
    title: "Senior Engineer",
    description: "We hire",
    requirements: "TS, React",
    employmentType: "full_time",
    workplaceType: "remote",
    location: "Lagos",
    salaryMin: 100000,
    salaryMax: 150000,
    salaryCurrency: "USD",
    experienceLevel: "senior",
  };
  const input = buildJobInput(job);
  assert.deepEqual(input, job);
});

test("buildJobInput handles null fields", () => {
  const input = buildJobInput({
    id: "job-1",
    title: "Engineer",
    description: null,
    requirements: null,
    employmentType: null,
    workplaceType: null,
    location: null,
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    experienceLevel: null,
  });
  assert.equal(input.title, "Engineer");
  assert.equal(input.description, null);
  assert.equal(input.salaryMin, null);
});

test("scoreColor returns emerald for high scores (80+)", () => {
  assert.match(scoreColor(80), /text-emerald-700/);
  assert.match(scoreColor(100), /text-emerald-700/);
  assert.match(scoreColor(80), /bg-emerald-50/);
});

test("scoreColor returns blue for medium-high scores (60-79)", () => {
  assert.match(scoreColor(60), /text-\[#1746D1\]/);
  assert.match(scoreColor(79), /text-\[#1746D1\]/);
  assert.match(scoreColor(60), /bg-blue-50/);
});

test("scoreColor returns amber for medium-low scores (40-59)", () => {
  assert.match(scoreColor(40), /text-amber-700/);
  assert.match(scoreColor(59), /text-amber-700/);
  assert.match(scoreColor(40), /bg-amber-50/);
});

test("scoreColor returns rose for low scores (below 40)", () => {
  assert.match(scoreColor(0), /text-rose-700/);
  assert.match(scoreColor(39), /text-rose-700/);
  assert.match(scoreColor(0), /bg-rose-50/);
});

test("scoreColor returns gray for null scores", () => {
  assert.match(scoreColor(null), /text-\[#64748B\]/);
  assert.match(scoreColor(null), /bg-\[#F8FAFF\]/);
});

test("scoreColor handles boundary scores", () => {
  assert.match(scoreColor(79), /text-\[#1746D1\]/);
  assert.match(scoreColor(80), /text-emerald-700/);
  assert.match(scoreColor(59), /text-amber-700/);
  assert.match(scoreColor(60), /text-\[#1746D1\]/);
  assert.match(scoreColor(39), /text-rose-700/);
  assert.match(scoreColor(40), /text-amber-700/);
});

test("buildCandidateProfileFromCv preserves numeric yearsExperience", () => {
  const profile = buildCandidateProfileFromCv({
    cvExtraction: { yearsExperience: 0 },
  });
  assert.equal(profile.yearsExperience, 0);
});

test("buildCandidateProfileFromCv handles null yearsExperience from CV", () => {
  const profile = buildCandidateProfileFromCv({
    cvExtraction: { yearsExperience: null },
  });
  assert.equal(profile.yearsExperience, null);
});

test("buildCandidateProfileFromCv skills array maps name/category/proficiency", () => {
  const cv = {
    skills: [
      { name: "Node.js", category: "Technical", proficiency: "Advanced" },
      { name: "SQL", category: "Databases", proficiency: null },
    ],
  };
  const profile = buildCandidateProfileFromCv({ cvExtraction: cv });
  assert.equal(profile.skills.length, 2);
  assert.equal(profile.skills[0].name, "Node.js");
  assert.equal(profile.skills[0].category, "Technical");
  assert.equal(profile.skills[0].proficiency, "Advanced");
  assert.equal(profile.skills[1].name, "SQL");
  assert.equal(profile.skills[1].proficiency, null);
});

test("buildCandidateProfileFromCv workExperience maps title/company/responsibilities", () => {
  const cv = {
    workExperience: [
      { title: "Senior Dev", company: "TechCo", responsibilities: "Led team" },
      { title: "Dev", company: "StartUp", responsibilities: null },
    ],
  };
  const profile = buildCandidateProfileFromCv({ cvExtraction: cv });
  assert.equal(profile.workExperience.length, 2);
  assert.equal(profile.workExperience[0].title, "Senior Dev");
  assert.equal(profile.workExperience[0].company, "TechCo");
  assert.equal(profile.workExperience[0].responsibilities, "Led team");
  assert.equal(profile.workExperience[1].responsibilities, null);
});

test("buildCandidateProfileFromCv education and certifications map correctly", () => {
  const cv = {
    education: [
      { degree: "BSc", institution: "Uni", fieldOfStudy: "CS" },
      { degree: "MSc", institution: "Tech", fieldOfStudy: "AI" },
    ],
    certifications: [{ name: "AWS SA" }, { name: "Azure" }],
  };
  const profile = buildCandidateProfileFromCv({ cvExtraction: cv });
  assert.equal(profile.education.length, 2);
  assert.equal(profile.education[0].degree, "BSc");
  assert.equal(profile.education[0].institution, "Uni");
  assert.equal(profile.education[0].fieldOfStudy, "CS");
  assert.equal(profile.certifications.length, 2);
  assert.equal(profile.certifications[0].name, "AWS SA");
  assert.equal(profile.certifications[1].name, "Azure");
});
