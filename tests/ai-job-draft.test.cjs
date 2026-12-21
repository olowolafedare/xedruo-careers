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

const { splitJobDraft } = require("../src/lib/ai/job-draft.ts");

test("a drafted job is split into description, responsibilities and requirements", () => {
  const expected = {
    description: "Lead our reporting.\n\nJoin a small team.",
    responsibilities: "Prepare monthly reports\nManage tax filings",
    requirements: "Accounting degree\nStrong Excel skills",
  };

  for (const [description, responsibilities, requirements] of [
    ["JOB DESCRIPTION", "KEY RESPONSIBILITIES", "REQUIRED QUALIFICATIONS AND SKILLS"],
    ["**Job Summary**", "## Responsibilities:", "3. Qualifications, Skills & Experience"],
  ]) {
    assert.deepEqual(
      splitJobDraft(
        [
          description, expected.description, "",
          responsibilities, expected.responsibilities, "",
          requirements, expected.requirements,
        ].join("\n"),
      ),
      expected,
    );
  }
});

test("a drafted job without usable sections is kept whole as the description", () => {
  for (const answer of ["Just a description.", "KEY RESPONSIBILITIES\nOnly a list"]) {
    assert.deepEqual(splitJobDraft(answer), {
      description: answer,
      responsibilities: "",
      requirements: "",
    });
  }
});
