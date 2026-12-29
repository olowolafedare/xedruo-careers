const assert = require("node:assert/strict");
const { createHmac } = require("node:crypto");
const fs = require("node:fs");
const { test } = require("node:test");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  });
  module._compile(outputText, filename);
};

const rules = require("../src/lib/badges/rules.ts");
const { staffCan, strongestRole } = require("../src/lib/admin/permissions.ts");
const { isPaystackSignature } = require("../src/lib/badges/paystack.ts");
const { isMissingTable } = require("../src/lib/db/missing-table.ts");
const { toCsv } = require("../src/features/admin/csv.ts");
const day = (value) => value.toISOString().slice(0, 10);

test("a review promised in 3 business days skips the weekend", () => {
  assert.equal(day(rules.addBusinessDays(new Date("2026-12-28T10:00:00Z"), 3)), "2026-12-31");
  assert.equal(day(rules.addBusinessDays(new Date("2027-01-07T10:00:00Z"), 3)), "2027-01-12");
  assert.equal(day(rules.addBusinessDays(new Date("2027-01-09T10:00:00Z"), 1)), "2027-01-11");
});

test("plans add whole months and never spill into the next one", () => {
  assert.equal(day(rules.addPlan(new Date("2027-01-31T10:00:00Z"), "monthly")), "2027-02-28");
  assert.equal(day(rules.addPlan(new Date("2026-11-30T10:00:00Z"), "quarterly")), "2027-02-28");
  assert.equal(day(rules.addPlan(new Date("2026-12-28T10:00:00Z"), "half_yearly")), "2027-06-28");
  assert.equal(day(rules.addPlan(new Date("2028-02-29T10:00:00Z"), "yearly")), "2029-02-28");
});

test("ID files are recognised by their contents, not their name", () => {
  assert.equal(rules.detectDocumentType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])).mime, "image/jpeg");
  assert.equal(rules.detectDocumentType(Buffer.from("%PDF-1.7")).extension, "pdf");
  assert.equal(rules.detectDocumentType(Buffer.from("<script>alert(1)</script>")), null);
  assert.equal(rules.detectDocumentType(Buffer.alloc(0)), null);
});

test("only the right staff roles can act", () => {
  assert.equal(strongestRole(["support", "admin"]), "admin");
  assert.equal(staffCan("support", "jobs.review"), false);
  assert.equal(staffCan("moderator", "jobs.review"), true);
  assert.equal(staffCan("moderator", "badges.manage"), false);
  assert.equal(staffCan("admin", "staff.manage"), false);
  assert.equal(staffCan("super_admin", "payments.manage"), true);
});

test("a payment notice counts only with a valid signature", () => {
  const signature = createHmac("sha512", "key").update("body").digest("hex");
  assert.equal(isPaystackSignature("body", signature, "key"), true);
  assert.equal(isPaystackSignature("body!", signature, "key"), false);
  assert.equal(isPaystackSignature("body", null, "key"), false);
  assert.equal(isPaystackSignature("body", signature, null), false);
});

test("only a missing table is forgiven, not other database errors", () => {
  assert.equal(isMissingTable({ cause: { code: "42P01" } }), true);
  assert.equal(isMissingTable({ cause: { code: "08006" } }), false);
  assert.equal(isMissingTable(null), false);
});

test("exported text can't run as a spreadsheet formula", () => {
  assert.match(toCsv([{ name: "=1+1", note: 'a,"b"' }]), /'=1\+1,"a,""b"""/);
});
