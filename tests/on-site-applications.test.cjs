const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");

const root = path.join(__dirname, "..");
require.extensions[".ts"] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    fileName: filename,
  });
  module._compile(outputText, filename);
};
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  return resolve.call(this, request.startsWith("@/") ? path.join(root, request.slice(2)) : request, ...rest);
};

const { getJobState } = require("../src/lib/applications/job-state.ts");
const { parseAtsUrl } = require("../src/lib/applications/ats-url.ts");
const { checkApplication } = require("../src/lib/applications/form.ts");
const { pickRoute } = require("../src/lib/applications/route.ts");
const { mapGreenhouseJob } = require("../src/lib/applications/channels/greenhouse.ts");
const { getWebhookProblem, signWebhook } = require("../src/lib/applications/channels/webhook.ts");
const { getNextAttempt } = require("../src/lib/applications/deliver.ts");
const { detectFileType } = require("../src/lib/storage/file-type.ts");

const now = new Date("2027-01-10T12:00:00Z");
const live = { status: "published", publishedAt: new Date("2027-01-01"), expiresAt: null, applicationDeadline: null };

test("a job is open, closed, paused or hidden", () => {
  assert.equal(getJobState(live, now), "open");
  assert.equal(getJobState({ ...live, expiresAt: new Date("2027-01-10T11:59:00Z") }, now), "closed");
  assert.equal(getJobState({ ...live, applicationDeadline: new Date("2027-01-10") }, now), "open", "the deadline day still counts");
  assert.equal(getJobState({ ...live, applicationDeadline: new Date("2027-01-09") }, now), "closed");
  assert.equal(getJobState({ ...live, status: "paused" }, now), "paused");
  assert.equal(getJobState({ ...live, status: "closed" }, now), "closed");
  for (const status of ["draft", "pending_review", "archived"]) assert.equal(getJobState({ ...live, status }, now), "hidden");
  assert.equal(getJobState({ ...live, status: "closed", publishedAt: null }, now), "hidden", "never went live");
});

test("only an employer's own board page names its recruitment system", () => {
  assert.deepEqual(parseAtsUrl("https://boards.greenhouse.io/Acme/jobs/123?gh_src=x"), { provider: "greenhouse", region: "global", board: "acme", postingId: "123" });
  assert.equal(parseAtsUrl("https://jobs.eu.lever.co/acme/5ac21346-8e0c-4494-8e7a-3eb92ff77902/apply").region, "eu");
  for (const url of ["https://acme.com/careers?gh_jid=123", "https://boards.greenhouse.io.evil.com/acme/jobs/1", "https://boards.greenhouse.io/acme", "javascript:alert(1)", "", null]) assert.equal(parseAtsUrl(url), null);
});

const facts = { hasReader: false, connection: null, approvedBoards: [], applicationEmail: null, externalPostingId: null, emailReady: true };
const own = { id: "j", companyId: "c", providerId: null, applicationUrl: null, originalJobUrl: null };
const imported = { ...own, providerId: "p", applicationUrl: "https://boards.greenhouse.io/acme/jobs/123" };
const board = { id: "i", companyId: "other", provider: "greenhouse", board: "Acme", region: "global" };

test("a form is offered only when the employer can receive it", () => {
  assert.equal(pickRoute(own, facts).kind, "external", "nobody at the company would read it");
  assert.deepEqual(pickRoute(own, { ...facts, hasReader: true }), { kind: "hireuo", inWorkspace: true, delivery: null });
  assert.equal(pickRoute(own, { ...facts, applicationEmail: "hr@acme.com" }).delivery.channel, "email");
  assert.equal(pickRoute(own, { ...facts, applicationEmail: "hr@acme.com", emailReady: false }).kind, "external");
});

test("an imported job is never treated as belonging to the company that stores it", () => {
  assert.equal(pickRoute(imported, { ...facts, hasReader: true, connection: board }).kind, "external");
  const route = pickRoute(imported, { ...facts, hasReader: true, approvedBoards: [board] });
  assert.equal(route.inWorkspace, false);
  assert.deepEqual(route.delivery, { channel: "greenhouse", integrationId: "i", target: { board: "Acme", region: "global", postingId: "123" } });
});

const form = {
  resume: "required", coverLetter: "required", coverLetterFile: true, phoneRequired: false, fullNameParts: 2, imagesAllowed: true,
  documents: [{ id: "d1", label: "Degree", required: true }], consents: [{ key: "gdpr", label: "Process my data", required: true }],
  questions: [
    { key: "a", label: "Start soon?", type: "yes_no", required: true, options: [] },
    { key: "b", label: "Tools", type: "multiple_choice", required: false, options: [{ value: "1", label: "Figma" }, { value: "2", label: "Sketch" }] },
  ],
};
const empty = { fullName: "", email: "", phone: "", location: "", linkedinUrl: "", portfolioUrl: "", coverLetter: "", resumeId: "", coverLetterId: "", documents: {}, answers: {}, consents: [], agreed: false };
const files = new Map([["cv", { id: "cv", name: "cv.pdf", mimeType: "application/pdf" }], ["photo", { id: "photo", name: "degree.png", mimeType: "image/png" }]]);

test("every missing answer is named", () => {
  const { errors, application } = checkApplication(form, empty, files);
  assert.equal(application, null);
  assert.deepEqual(Object.keys(errors).sort(), ["agreed", "consent:gdpr", "coverLetter", "doc:d1", "email", "fullName", "q:a", "resume"]);
});

test("a complete form is cleaned, and answers are kept in words", () => {
  const input = { ...empty, fullName: " Ada  Obi ", email: "ada@example.com", linkedinUrl: "linkedin.com/in/ada", coverLetter: "Hello", resumeId: "cv", documents: { d1: "photo" }, answers: { a: ["yes"], b: ["1", "2"] }, consents: ["gdpr", "made-up"], agreed: true };
  const { application } = checkApplication(form, input, files);
  assert.equal(application.fullName, "Ada Obi");
  assert.equal(application.linkedinUrl, "https://linkedin.com/in/ada");
  assert.equal(application.answers[1].text, "Figma; Sketch");
  assert.deepEqual(application.consents, ["gdpr"]);
  assert.deepEqual(application.documents.map(({ purpose }) => purpose), ["resume", "requested"]);

  const bad = checkApplication(form, { ...input, fullName: "Ada", email: "ada@", linkedinUrl: "javascript:alert(1)", resumeId: "photo", documents: { d1: "someone-elses" }, answers: { a: ["maybe"], b: ["9"] } }, files).errors;
  assert.deepEqual(Object.keys(bad).sort(), ["doc:d1", "email", "fullName", "linkedinUrl", "q:a", "q:b", "resume"]);
});

test("Greenhouse questions become form questions, and a form that can't be complete is refused", () => {
  const job = {
    questions: [
      { required: true, label: "First Name", fields: [{ name: "first_name", type: "input_text" }] },
      { required: true, label: "Resume", fields: [{ name: "resume", type: "input_file" }, { name: "resume_text", type: "textarea" }] },
      { required: true, label: "Visa?", fields: [{ name: "question_1", type: "multi_value_single_select", values: [{ value: 0, label: "No" }] }] },
      { required: false, label: "Tools", fields: [{ name: "question_2[]", type: "multi_value_multi_select", values: [{ value: 7, label: "Figma" }] }] },
    ],
  };
  const mapped = mapGreenhouseJob(job);
  assert.equal(mapped.resume, "required");
  assert.equal(mapped.coverLetter, "off");
  assert.deepEqual(mapped.questions.map(({ key, type }) => [key, type]), [["question_1", "single_choice"], ["question_2", "multiple_choice"]]);
  assert.deepEqual(mapped.questions[0].options, [{ value: "0", label: "No" }]);
  assert.equal(mapGreenhouseJob({ ...job, demographic_questions: { questions: [{ required: true }] } }), null);
  assert.equal(mapGreenhouseJob({ questions: [{ required: true, label: "Odd", fields: [{ name: "question_9", type: "new_type" }] }] }), null);
});

test("webhooks go only to public https addresses and are signed", () => {
  assert.equal(getWebhookProblem("https://hr.acme.com/applications"), null);
  for (const url of ["http://hr.acme.com", "https://localhost/x", "https://127.0.0.1", "https://[::1]/", "https://db.internal/x", "https://u:p@acme.com", "https://acme.com:8443", "nope"]) assert.ok(getWebhookProblem(url), url);
  assert.match(signWebhook("secret", 1, "{}"), /^[0-9a-f]{64}$/);
  assert.notEqual(signWebhook("secret", 1, "{}"), signWebhook("secret", 2, "{}"));
});

test("deliveries wait longer each time and then stop", () => {
  const waits = Array.from({ length: 8 }, (_, index) => getNextAttempt(index + 1, now));
  assert.equal(waits[0].getTime() - now.getTime(), 10 * 60_000);
  assert.ok(waits[1] > waits[0]);
  assert.equal(waits[7], null);
});

test("files are recognised by what is in them", () => {
  const pdf = Buffer.from("%PDF-1.7");
  assert.equal(detectFileType("cv.PDF", pdf).mime, "application/pdf");
  assert.equal(detectFileType("cv.docx", pdf), null);
  assert.equal(detectFileType("cv.exe", pdf), null);
});
