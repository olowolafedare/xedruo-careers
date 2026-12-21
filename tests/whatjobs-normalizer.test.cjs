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
    title: "Software Engineer",
    company: "Acme Corp",
    snippet: "<h3>Build great things</h3><p>with care</p>",
    location: "Toronto, ON",
    salary: "$80,000 - $120,000 CAD annual",
    job_type: "full-time",
    url: "https://en-ca.whatjobs.com/pub_api__cpl__123__8133?utm_source=8133",
    age_days: 10,
    postcode: "M5V 2T6",
  };

  const result = normalizeWhatJobsJob(source, "CA", "8133");
  const expectedPublishedAt = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);

  assert.equal(result.externalId, "123");
  assert.equal(result.title, "Software Engineer");
  assert.equal(result.companyName, "Acme Corp");
  assert.equal(result.description, "Build great things with care");
  assert.equal(result.location, "Toronto, ON");
  assert.equal(result.city, undefined);
  assert.equal(result.state, undefined);
  assert.equal(result.country, "CA");
  assert.equal(result.employmentType, "full_time");
  assert.equal(result.workplaceType, "onsite");
  assert.equal(result.salaryMin, 80000);
  assert.equal(result.salaryMax, 120000);
  assert.equal(result.salaryCurrency, "CAD");
  assert.equal(result.experienceLevel, undefined);
  assert.equal(result.externalUrl, source.url);
  assert.equal(result.applicationUrl, source.url);
  assert.ok(Math.abs(result.publishedAt.getTime() - expectedPublishedAt.getTime()) < 1000);
  assert.equal(result.expiresAt, undefined);
  assert.equal(result.industries, undefined);
  assert.equal(result.skills, undefined);
  assert.equal(result.sourceCountry, "CA");
  assert.equal(result.sourcePublisherId, "8133");
  assert.equal(result.rawData.sourceCountry, "CA");
  assert.equal(result.rawData.sourcePublisherId, "8133");
  assert.equal(result.rawData.sourceProvider, "whatjobs");
  assert.equal(result.rawData.title, "Software Engineer");
});

test("normalizeWhatJobsJob clamps invalid salary ranges to satisfy the DB check constraint", () => {
  const source = {
    title: "Engineer",
    company: "Co",
    snippet: "<p>desc</p>",
    location: "Toronto",
    salary: "$100,000 - $0",
    job_type: "full-time",
    url: "https://en-ca.whatjobs.com/pub_api__cpl__999__8133",
    age_days: 1,
  };

  const result = normalizeWhatJobsJob(source, "CA", "8133");

  assert.ok(result.salaryMin !== undefined, "salaryMin should be set");
  assert.ok(result.salaryMax !== undefined, "salaryMax should be set");
  assert.ok(result.salaryMax >= result.salaryMin, "salaryMax must be >= salaryMin");
  assert.ok(result.salaryMin >= 0 && result.salaryMax >= 0, "salaries must be non-negative");
});

test("normalizeWhatJobsJob defaults missing fields", () => {
  const source = {
    title: "Designer",
    company: "Design Co",
    snippet: "",
    url: "https://en-ca.whatjobs.com/pub_api__cpl__456__8133",
  };

  const result = normalizeWhatJobsJob(source, "GB", "gb-publisher-id");

  assert.equal(result.externalId, "456");
  assert.equal(result.title, "Designer");
  assert.equal(result.companyName, "Design Co");
  assert.equal(result.description, "");
  assert.equal(result.location, "");
  assert.equal(result.country, "GB");
  assert.equal(result.employmentType, "full_time");
  assert.equal(result.workplaceType, "onsite");
  assert.equal(result.salaryMin, undefined);
  assert.equal(result.salaryMax, undefined);
  assert.equal(result.salaryCurrency, undefined);
  assert.equal(result.experienceLevel, undefined);
  assert.equal(result.applicationUrl, source.url);
  assert.equal(result.expiresAt, undefined);
  assert.equal(result.sourceCountry, "GB");
  assert.equal(result.sourcePublisherId, "gb-publisher-id");
  assert.deepEqual(result.rawData, { sourceCountry: "GB", sourcePublisherId: "gb-publisher-id", sourceProvider: "whatjobs", title: "Designer", company: "Design Co", snippet: "", url: source.url });
});
