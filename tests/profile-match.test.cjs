/* eslint-disable @typescript-eslint/no-require-imports */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { test } = require("node:test");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};

const { createProfileExplainer, createProfileMatcher } = require("../src/lib/ai/profile-match.ts");
const { toPercent } = require("../src/lib/ai/job-matching-pure.ts");
const { getProfileCompletion } = require("../src/lib/candidate/profile-completion.ts");

const skills = (...names) => names.map((name) => ({ name, category: null, proficiency: null }));
const accountant = {
  headline: "Senior Accountant",
  yearsExperience: 6,
  workExperience: [{ title: "Accountant", company: null, responsibilities: null }],
  skills: skills("Tax", "Excel", "QuickBooks", "Payroll", "IFRS"),
};
const lagos = { state: "Lagos", country: "Nigeria", workplacePreference: "hybrid" };
const job = (values) => ({
  title: "Senior Accountant",
  description: "Prepare tax and payroll in Excel and QuickBooks to IFRS standards.",
  requirements: null,
  location: "Lagos, Nigeria",
  workplaceType: "hybrid",
  experienceLevel: "senior",
  ...values,
});

test("the ideal job is 100% and unrelated work is 1%", () => {
  const match = createProfileMatcher(accountant, lagos);
  assert.equal(match(job()), 100);
  assert.equal(match(job({ title: "Registered Nurse", description: "Care for patients." })), 1);
});

test("a job that fits less scores less", () => {
  const match = createProfileMatcher(accountant, lagos);
  const farAway = match(job({ location: "London, UK", workplaceType: "onsite" }));
  const fewerSkills = match(job({ description: "Prepare tax returns." }));
  const otherRole = match(job({ title: "Payroll Officer", description: "Run payroll in Excel." }));
  assert.ok(farAway < 100 && farAway > 60, String(farAway));
  assert.ok(fewerSkills < 100, String(fewerSkills));
  assert.ok(otherRole > 1 && otherRole < 100, String(otherRole));
});

test("skills are found as whole words only", () => {
  const match = createProfileMatcher({ skills: skills("Java") });
  assert.equal(match(job({ title: "Manager", description: "Build with JavaScript." })), 1);
  assert.equal(match(job({ title: "Manager", description: "Build with Java." })), 100);
  const cpp = createProfileMatcher({ skills: skills("C++") });
  assert.equal(cpp(job({ title: "Manager", description: "Strong C++, please" })), 100);
});

test("a profile with nothing to compare has no match", () => {
  assert.equal(createProfileMatcher(null), null);
  assert.equal(createProfileMatcher({ fullName: "Ada", skills: [] }), null);
});

test("AI scores become whole percentages the database accepts", () => {
  assert.equal(toPercent(72.5), 73);
  assert.equal(toPercent(0.8), 80);
  assert.equal(toPercent(140), 100);
  assert.equal(toPercent(-3), 0);
  assert.equal(toPercent("72"), null);
  assert.equal(toPercent(NaN), null);
});

const empty = { profile: null, hasResume: false, hasPicture: false, workExperienceCount: 0, educationCount: 0, skillsCount: 0 };

test("an empty profile is 0% and its missing items add up to 100", () => {
  const { percent, missing } = getProfileCompletion(empty);
  assert.equal(percent, 0);
  assert.equal(missing.reduce((sum, { points }) => sum + points, 0), 100);
});

test("a full profile is 100%, also for a first job seeker", () => {
  const { percent, missing } = getProfileCompletion({
    profile: {
      fullName: "Ada Obi", headline: "Accountant", summary: "I keep books.", phone: "1", country: "Nigeria",
      state: "Lagos", yearsExperience: 0, workplacePreference: "any", searchTiming: "exploring",
    },
    hasResume: true, hasPicture: true, workExperienceCount: 0, educationCount: 1, skillsCount: 3,
  });
  assert.equal(percent, 100);
  assert.deepEqual(missing, []);
});

test("blank text does not count as filled in", () => {
  assert.equal(getProfileCompletion({ ...empty, profile: { fullName: "  " } }).percent, 0);
});

test("the parts explain the score and name the matching skills", () => {
  const explain = createProfileExplainer(accountant, lagos);
  const { score, parts, matchedSkills } = explain(job({ description: "Prepare tax returns in QuickBooks." }));
  assert.equal(score, createProfileMatcher(accountant, lagos)(job({ description: "Prepare tax returns in QuickBooks." })));
  assert.deepEqual(matchedSkills, ["Tax", "QuickBooks"]);
  assert.deepEqual(parts, { title: 100, skills: 40, experience: 100, location: 100 });
});

test("a part with nothing to compare is left out", () => {
  const { parts } = createProfileExplainer({ skills: skills("Tax") })(job());
  assert.equal(parts.experience, null);
  assert.equal(parts.location, null);
  assert.equal(createProfileExplainer(null), null);
});
