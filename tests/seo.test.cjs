/* eslint-disable @typescript-eslint/no-require-imports */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const Module = require("node:module");
const ts = require("typescript");

const root = path.join(__dirname, "..");
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  return resolve.call(this, request.startsWith("@/") ? path.join(root, `${request.slice(2)}.ts`) : request, ...rest);
};
for (const extension of [".ts", ".tsx"]) {
  require.extensions[extension] = (module, filename) => {
    module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
      fileName: filename,
    }).outputText, filename);
  };
}

const { resolvePlace } = require("../src/lib/seo/places.ts");
const { toSafeJson } = require("../src/lib/seo/json-ld.tsx");
const { getEmployerName, getJobMetaDescription, getJobMetaTitle } = require("../src/lib/seo/job-meta.ts");
const { toDescriptionHtml } = require("../src/lib/seo/job-posting.ts");

const countries = [{ code: "NG", name: "Nigeria", slug: "nigeria" }, { code: "GB", name: "United Kingdom", slug: "united-kingdom" }];
const place = (location, more = {}) => {
  const found = resolvePlace({ location, ...more }, countries);
  return found && [found.countryCode, found.city?.name ?? null];
};

test("a hand-typed place gives the right country and city", () => {
  assert.deepEqual(place("Aba Ekpe"), ["NG", "Aba"]);
  assert.deepEqual(place("Lekki, Lagos"), ["NG", "Lagos"]);
  assert.deepEqual(place("Lagos, Nigeria"), ["NG", "Lagos"]);
  assert.deepEqual(place("Kwara"), ["NG", null]);
  assert.deepEqual(place("London, UK"), ["GB", "London"]);
  assert.deepEqual(place("Accra, Ghana"), ["GH", "Accra"]);
  assert.deepEqual(place("Lagos, Portugal"), ["PT", "Lagos"]);
  assert.deepEqual(place("Leeds, West Yorkshire", { countryCode: "gb" }), ["GB", "Leeds"]);
});

test("an unknown place is not guessed", () => {
  assert.equal(place("Chicago"), null);
  assert.equal(place("Somewhere"), null);
  assert.equal(place(null), null);
  assert.deepEqual(place(null, { currency: "NGN" }), ["NG", null]);
  assert.equal(place("Chicago", { currency: "NGN" }), null);
});

test("text from an employer cannot run as code", () => {
  const data = { description: "</script><script>alert(1)</script> & more" };
  const json = toSafeJson(data);
  assert.ok(!/[<>&]/.test(json));
  assert.deepEqual(JSON.parse(json), data);
  assert.equal(toDescriptionHtml([{ text: "<b>Hi</b>\nyou" }, { title: "Duties", text: null }]), "<p>&lt;b&gt;Hi&lt;/b&gt;<br>you</p>");
});

test("each job gets its own title and description", () => {
  const job = { title: "Accountant", description: "Prepare the monthly accounts. ".repeat(20), companyName: "Dangote Group", location: "Lagos", workplaceType: "onsite", employmentType: "full_time", salaryMin: 200000, salaryMax: 350000, salaryCurrency: "NGN" };
  assert.equal(getJobMetaTitle(job), "Accountant at Dangote Group, Lagos");
  assert.equal(getJobMetaTitle({ ...job, companyName: "Hiring Company", workplaceType: "remote" }), "Accountant job, Remote");
  assert.ok(getJobMetaDescription(job).startsWith("Accountant at Dangote Group, Lagos (full-time). NGN 200,000 – NGN 350,000. Prepare"));
  assert.ok(getJobMetaDescription(job).length <= 160);
  assert.equal(getEmployerName(" hiring company "), null);
});
