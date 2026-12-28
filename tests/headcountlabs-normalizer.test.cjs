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

const { normalizeHeadcountJob } = require("../src/lib/integrations/headcountlabs/normalizer.ts");

const known = (value) => ({ state: "known", value });
const omitted = { state: "source_omitted" };
const now = new Date("2026-12-28T12:00:00Z");
const posting = (values) => ({
  posting_status: "listed",
  posting_url: known("https://jobs.example.com/1"),
  application_url: known("https://jobs.example.com/1/apply"),
  pay: omitted,
  source_posted_at: "2026-12-20T00:00:00Z",
  attribution: { required: null, text: null, link: null },
  ...values,
});
const job = (values) => ({
  job_id: "a",
  currentness: "current",
  employer_name: known("Zed Ltd"),
  title: known("Senior Accountant"),
  description: known(`Prepare tax returns in Excel. ${"More about the work. ".repeat(60)}`),
  work_arrangement: known("in_person"),
  locations: [known({ city: "Ikeja", region: "Lagos", country: "NG" })],
  job_first_seen_at: "2026-12-21T00:00:00Z",
  postings: [posting()],
  ...values,
});
const normalize = (values) => normalizeHeadcountJob(job(values), "NG", now);

test("a job is prepared with a short preview, its skills and the original link", () => {
  const result = normalize();
  assert.equal(result.location, "Ikeja, Lagos, Nigeria");
  assert.equal(result.workplaceType, "onsite");
  assert.equal(result.experienceLevel, "senior");
  assert.equal(result.applyUrl, "https://jobs.example.com/1/apply");
  assert.equal(result.postedAt.toISOString(), "2026-12-20T00:00:00.000Z");
  assert.ok(result.description.length <= 451 && result.description.endsWith("…"));
  assert.match(result.requirements, /Tax, Excel/);
});

test("closed jobs and jobs with missing details or unsafe links are left out", () => {
  assert.equal(normalize({ currentness: "not_current" }), null);
  assert.equal(normalize({ employer_name: omitted }), null);
  assert.equal(normalize({ postings: [] }), null);
  assert.equal(normalize({ postings: [posting({ posting_status: "no_longer_listed" })] }), null);
  assert.equal(normalize({ postings: [posting({ application_url: known("javascript:alert(1)"), posting_url: omitted })] }), null);
});

test("only yearly pay is listed as the salary", () => {
  const yearly = normalize({ postings: [posting({ pay: known({ min: 90000.4, max: 60000, currency: "usd", interval: "year" }) })] });
  assert.deepEqual([yearly.salaryMin, yearly.salaryMax, yearly.salaryCurrency], [60000, 90000, "USD"]);
  const monthly = normalize({ postings: [posting({ pay: known({ min: 150000, max: 200000, currency: "NGN", interval: "month" }) })] });
  assert.equal(monthly.salaryMin, null);
  assert.match(monthly.description, /^Pay: NGN 150,000 – 200,000 per month\. Prepare/);
});

test("the searched country is shown when a job is open in several", () => {
  const result = normalize({ locations: [known({ city: "London", country: "GB" }), known({ city: "Lagos", region: "Lagos", country: "NG" })] });
  assert.equal(result.location, "Lagos, Nigeria");
  assert.equal(result.countryCode, "NG");
});

test("email addresses stay out of the preview and future dates become today", () => {
  const result = normalize({ description: known("Write to ada@example.com today."), postings: [posting({ source_posted_at: "2027-05-01T00:00:00Z" })] });
  assert.ok(!result.description.includes("@"));
  assert.equal(result.postedAt, now);
});
