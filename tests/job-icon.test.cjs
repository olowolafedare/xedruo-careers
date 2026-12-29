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
require.extensions[".ts"] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  }).outputText, filename);
};

// Only the name of each icon matters here, not the drawing.
const icons = new Proxy({}, { get: (_, name) => (name === "__esModule" ? true : String(name)) });
const load = Module._load;
Module._load = function (request, ...rest) {
  return request === "lucide-react" ? icons : load.call(this, request, ...rest);
};
const { getJobLook } = require("../src/components/candidate/job-icon.ts");

test("a job gets the icon of its line of work", () => {
  for (const [title, icon] of [
    ["Full body builder", icons.Dumbbell],
    ["Senior Accountant", icons.Calculator],
    ["Delivery Driver", icons.Truck],
    ["Registered Nurse", icons.HeartPulse],
    ["Software Developer", icons.CodeXml],
    ["Something else entirely", icons.BriefcaseBusiness],
  ]) assert.equal(getJobLook(title)[0], icon, title);
});
