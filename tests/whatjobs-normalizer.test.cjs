const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};

const { normalizeWhatJobsJob } = require("../src/lib/integrations/whatjobs/normalizer");

test("normalizeWhatJobsJob maps all fields correctly", () => {
  const source = {
    id: "wj-123",
    title: "Software Engineer",
    company: "Acme Corp",
    description: "Build great things",
    location: "Toronto, ON",
    city: "Toronto",
    state: "ON",
    country: "CA",
    job_type: "full-time",
    workplace_type: "remote",
    salary_min: 80000,
    salary_max: 120000,
    salary_currency: "CAD",
    experience_level: "mid",
    url: "https://en-ca.whatjobs.com/job/123",
    apply_url: "https://en-ca.whatjobs.com/apply/123",
    published_at: "2024-01-15T09:00:00Z",
    expires_at: "2024-02-15T09:00:00Z",
    categories: ["Technology", "Engineering"],
    skills: ["TypeScript", "React"],
    raw: { foo: "bar" },
  };

  const result = normalizeWhatJobsJob(source, "CA", "8133");

  assert.equal(result.externalId, "wj-123");
  assert.equal(result.title, "Software Engineer");
  assert.equal(result.companyName, "Acme Corp");
  assert.equal(result.description, "Build great things");
  assert.equal(result.location, "Toronto, ON");
  assert.equal(result.city, "Toronto");
  assert.equal(result.state, "ON");
  assert.equal(result.country, "CA");
  assert.equal(result.employmentType, "full_time");
  assert.equal(result.workplaceType, "remote");
  assert.equal(result.salaryMin, 80000);
  assert.equal(result.salaryMax, 120000);
  assert.equal(result.salaryCurrency, "CAD");
  assert.equal(result.experienceLevel, "mid");
  assert.equal(result.externalUrl, "https://en-ca.whatjobs.com/job/123");
  assert.equal(result.applicationUrl, "https://en-ca.whatjobs.com/apply/123");
  assert.deepEqual(result.industries, ["Technology", "Engineering"]);
  assert.deepEqual(result.skills, ["TypeScript", "React"]);
  assert.equal(result.sourceCountry, "CA");
  assert.equal(result.sourcePublisherId, "8133");
  assert.deepEqual(result.rawData.sourceCountry, "CA");
  assert.deepEqual(result.rawData.sourcePublisherId, "8133");
  assert.deepEqual(result.rawData.sourceProvider, "whatjobs");
});

test("normalizeWhatJobsJob defaults missing fields", () => {
  const source = {
    id: "wj-456",
    title: "Designer",
    company: "Design Co",
    description: "Make it pretty",
    url: "https://en-ca.whatjobs.com/job/456",
  };

  const result = normalizeWhatJobsJob(source, "GB", "gb-publisher-id");

  assert.equal(result.externalId, "wj-456");
  assert.equal(result.title, "Designer");
  assert.equal(result.companyName, "Design Co");
  assert.equal(result.description, "Make it pretty");
  assert.equal(result.location, "");
  assert.equal(result.country, "GB");
  assert.equal(result.employmentType, "full_time");
  assert.equal(result.workplaceType, "onsite");
  assert.equal(result.salaryCurrency, "CAD");
  assert.equal(result.experienceLevel, undefined);
  assert.equal(result.applicationUrl, undefined);
  assert.equal(result.expiresAt, undefined);
  assert.equal(result.sourceCountry, "GB");
  assert.equal(result.sourcePublisherId, "gb-publisher-id");
  assert.deepEqual(result.rawData, { sourceCountry: "GB", sourcePublisherId: "gb-publisher-id", sourceProvider: "whatjobs" });
});
