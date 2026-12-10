/* eslint-disable @typescript-eslint/no-require-imports */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const { test, afterEach } = require("node:test");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};

const partnerDir = path.resolve(__dirname, "../src/plugins/xedrion/partner");

function load(name) {
  for (const key of Object.keys(require.cache)) {
    if (key.startsWith(partnerDir)) delete require.cache[key];
  }
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === "server-only" && parent?.filename?.startsWith(partnerDir)) return {};
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    return require(path.join(partnerDir, name));
  } finally {
    Module._load = originalLoad;
  }
}

const originalEnv = { ...process.env };
afterEach(() => {
  process.env = { ...originalEnv };
});

function request(headers) {
  return new Request("https://hireuo.test/api/partner/xedrion/v1/me", { headers });
}

test("partner API is off without HIREUO_PARTNER_API_KEY", () => {
  delete process.env.HIREUO_PARTNER_API_KEY;
  const { verifyPartnerRequest } = load("auth.ts");
  const originalError = console.error;
  console.error = () => {};
  try {
    const result = verifyPartnerRequest(request({ authorization: "Bearer anything" }));
    assert.equal(result.ok, false);
    assert.equal(result.status, 503);
    assert.doesNotMatch(result.error, /HIREUO_PARTNER_API_KEY/);
  } finally {
    console.error = originalError;
  }
});

test("partner API rejects a missing or wrong key", () => {
  process.env.HIREUO_PARTNER_API_KEY = "partner-secret";
  const { verifyPartnerRequest } = load("auth.ts");
  assert.equal(verifyPartnerRequest(request({})).status, 401);
  assert.equal(verifyPartnerRequest(request({ authorization: "Bearer wrong" })).status, 401);
  assert.equal(verifyPartnerRequest(request({ authorization: "Bearer partner-secret-and-more" })).status, 401);
});

test("partner API accepts the key and reads the Xedruo identity", () => {
  process.env.HIREUO_PARTNER_API_KEY = "partner-secret";
  const { verifyPartnerRequest } = load("auth.ts");
  assert.deepEqual(verifyPartnerRequest(request({ authorization: "Bearer partner-secret" })), { ok: true, identityId: null });
  assert.deepEqual(
    verifyPartnerRequest(request({ authorization: "Bearer partner-secret", "x-xedruo-identity": "user-123" })),
    { ok: true, identityId: "user-123" },
  );
  assert.equal(
    verifyPartnerRequest(request({ authorization: "Bearer partner-secret", "x-xedruo-identity": "x".repeat(201) })).status,
    400,
  );
});

test("job search parameters are cleaned and bounded", () => {
  const { parseJobSearchParams } = load("params.ts");
  const parsed = parseJobSearchParams(
    new URLSearchParams("q=Senior  Accountant%_ a b c d e f g&location=La%gos&workplace=remote&type=full_time&page=2&pageSize=500"),
  );
  assert.deepEqual(parsed.keywords, ["senior", "accountant"]);
  assert.equal(parsed.location, "La gos");
  assert.equal(parsed.workplace, "remote");
  assert.equal(parsed.employmentType, "full_time");
  assert.equal(parsed.page, 2);
  assert.equal(parsed.pageSize, 10);

  const empty = parseJobSearchParams(new URLSearchParams("workplace=moon&type=forever&page=-1"));
  assert.deepEqual(empty.keywords, []);
  assert.equal(empty.location, null);
  assert.equal(empty.workplace, null);
  assert.equal(empty.employmentType, null);
  assert.equal(empty.page, 1);
});

test("job display helpers", () => {
  const { formatLocation, summarize, applicationStatusLabel, isUuid } = load("params.ts");
  assert.equal(formatLocation({ workplaceType: "remote", location: null, city: null, state: null, country: "Nigeria" }), "Remote (Nigeria)");
  assert.equal(formatLocation({ workplaceType: "onsite", location: " ", city: "Lagos", state: null, country: "Nigeria" }), "Lagos, Nigeria");
  assert.equal(formatLocation({ workplaceType: "onsite", location: null, city: null, state: null, country: null }), null);
  assert.equal(summarize("word ".repeat(100), 50).endsWith("…"), true);
  assert.equal(applicationStatusLabel("rejected"), "Not selected");
  assert.equal(isUuid("2b1e7d0c-8f5a-4c3e-9b1d-0a2b3c4d5e6f"), true);
  assert.equal(isUuid("not-a-uuid"), false);
});
