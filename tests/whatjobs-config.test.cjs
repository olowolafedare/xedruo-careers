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

// Clear require cache and set env vars before loading config
delete require.cache[require.resolve("../src/lib/integrations/whatjobs/config")];

process.env.WHATJOBS_PUBLISHER_ID_CA = "8133";
process.env.WHATJOBS_PUBLISHER_ID_GB = "gb-12345";
process.env.WHATJOBS_PUBLISHER_ID_US = "us-67890";
process.env.WHATJOBS_API_KEY = "test-api-key";
process.env.WHATJOBS_BASE_URL = "https://api.whatjobs.com";
process.env.WHATJOBS_ENDPOINT = "/api/v1/jobs.json";
process.env.WHATJOBS_DEFAULT_RADIUS = "50";
process.env.WHATJOBS_DEFAULT_LIMIT = "50";

const { whatjobsConfig } = require("../src/lib/integrations/whatjobs/config");

test("getPublisherId returns the correct ID for CA", () => {
  assert.equal(whatjobsConfig.getPublisherId("CA"), "8133");
});

test("getPublisherId returns the correct ID for GB", () => {
  assert.equal(whatjobsConfig.getPublisherId("GB"), "gb-12345");
});

test("getPublisherId returns the correct ID for US", () => {
  assert.equal(whatjobsConfig.getPublisherId("US"), "us-67890");
});

test("getPublisherId returns null for unconfigured country", () => {
  assert.equal(whatjobsConfig.getPublisherId("FR"), null);
  assert.equal(whatjobsConfig.getPublisherId("DE"), null);
});

test("isConfigured returns true for configured countries", () => {
  assert.equal(whatjobsConfig.isConfigured("CA"), true);
  assert.equal(whatjobsConfig.isConfigured("GB"), true);
  assert.equal(whatjobsConfig.isConfigured("US"), true);
});

test("isConfigured returns false for unconfigured countries", () => {
  assert.equal(whatjobsConfig.isConfigured("FR"), false);
  assert.equal(whatjobsConfig.isConfigured("NG"), false);
});

test("getConfiguredCountries returns all configured country codes", () => {
  const countries = whatjobsConfig.getConfiguredCountries().sort();
  assert.deepEqual(countries, ["CA", "GB", "US"]);
});

test("getCountryConfig returns correct config for CA", () => {
  const config = whatjobsConfig.getCountryConfig("CA");
  assert.equal(config.countryCode, "CA");
  assert.equal(config.publisherId, "8133");
  assert.equal(config.isConfigured, true);
  assert.equal(config.isEnabled, true);
});

test("getCountryConfig returns unconfigured config for FR", () => {
  const config = whatjobsConfig.getCountryConfig("FR");
  assert.equal(config.countryCode, "FR");
  assert.equal(config.publisherId, null);
  assert.equal(config.isConfigured, false);
  assert.equal(config.isEnabled, false);
});

test("getAllCountryConfigs returns configs for all configured countries", () => {
  const configs = whatjobsConfig.getAllCountryConfigs();
  const codes = configs.map(c => c.countryCode).sort();
  assert.deepEqual(codes, ["CA", "GB", "US"]);
  assert.equal(configs.find(c => c.countryCode === "CA").publisherId, "8133");
  assert.equal(configs.find(c => c.countryCode === "GB").publisherId, "gb-12345");
  assert.equal(configs.find(c => c.countryCode === "US").publisherId, "us-67890");
});
