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

const { getProfileSearchTerms, pickRecommendations, stemWord } = require("../src/lib/ai/job-recommendations-pure.ts");
const { formatSalary, formatJobPlace } = require("../src/lib/hireuo-jobs.ts");
const { JOB_CATEGORIES } = require("../src/lib/job-categories.ts");

test("an accountant's CV searches for accounting work, not for 'senior'", () => {
  const { roles, skills } = getProfileSearchTerms({
    headline: "Senior Accountant | 8 years in audit",
    workExperience: [{ title: "Accounting Officer", company: null, responsibilities: null }],
    skills: [{ name: " Tax ", category: null, proficiency: null }],
  });
  assert.deepEqual(roles, ["account"]);
  assert.deepEqual(skills, ["tax"]);
});

test("related words share a stem", () => {
  assert.equal(stemWord("accountant"), stemWord("accounting"));
  assert.equal(stemWord("nurse"), "nurse");
});

test("an empty profile has nothing to match on", () => {
  assert.deepEqual(getProfileSearchTerms(null), { roles: [], skills: [] });
});

test("only matches of 60% or more are recommended, best first", () => {
  const picked = pickRecommendations([
    { id: "low", score: 59, titleMatches: true },
    { id: "ok", score: 60, titleMatches: false },
    { id: "unscored", score: null, titleMatches: true },
    { id: "unscored-other-field", score: null, titleMatches: false },
    { id: "best", score: 92, titleMatches: true },
  ], 8);
  assert.deepEqual(picked.map(({ id }) => id), ["best", "ok", "unscored"]);
});

test("salary and location always say something", () => {
  assert.equal(formatSalary(null, null, null), "Salary not specified");
  assert.equal(formatSalary(0, 0, "USD"), "Salary not specified");
  assert.equal(formatSalary(200000, 350000, "NGN"), "NGN 200,000 – NGN 350,000");
  assert.equal(formatSalary(500, null, "GBP"), "From GBP 500");
  assert.equal(formatJobPlace(" ", null), "Location not specified");
});

test("category names and slugs are unique", () => {
  for (const key of ["name", "slug"]) {
    assert.equal(new Set(JOB_CATEGORIES.map((category) => category[key])).size, JOB_CATEGORIES.length);
  }
});
