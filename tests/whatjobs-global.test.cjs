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

// Helper: set env, clear config + client caches, return fresh modules
function freshModules(envVars) {
  // Restore env to clean state first
  for (const key of Object.keys(process.env)) {
    if (key.startsWith("WHATJOBS_")) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, envVars);

  // Clear all whatjobs-related caches to ensure fresh config + client instances
  for (const cacheKey of Object.keys(require.cache)) {
    if (cacheKey.includes("whatjobs")) {
      delete require.cache[cacheKey];
    }
  }

  const configMod = require("../src/lib/integrations/whatjobs/config");
  const clientMod = require("../src/lib/integrations/whatjobs/client");

  return { configMod, clientMod };
}

function restoreEnv() {
  for (const key of Object.keys(process.env)) {
    if (key.startsWith("WHATJOBS_")) {
      delete process.env[key];
    }
  }
}

// Helper to create a mock fetch
function createMockFetch(handlers) {
  const calls = [];
  const originalFetch = global.fetch;

  global.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    const u = new URL(String(url));
    const publisher = u.searchParams.get("publisher");
    const userIp = u.searchParams.get("user_ip");
    const userAgent = u.searchParams.get("user_agent");

    for (const handler of handlers) {
      if (handler.match(u, publisher, userIp, userAgent)) {
        return handler.response(u, publisher, userIp, userAgent);
      }
    }

    return new Response(JSON.stringify({ error: "not found" }), {
      status: 404,
      headers: { "content-type": "application/json" },
    });
  };

  global.fetch.calls = calls;
  global.fetch.restore = () => { global.fetch = originalFetch; };
  return global.fetch;
}

test("config: CA publisher ID is 8133, GB and US are separate", () => {
  const { configMod } = freshModules({
    WHATJOBS_PUBLISHER_ID_CA: "8133",
    WHATJOBS_PUBLISHER_ID_GB: "gb-publisher-123",
    WHATJOBS_PUBLISHER_ID_US: "us-publisher-456",
  });

  try {
    assert.equal(configMod.whatjobsConfig.getPublisherId("CA"), "8133");
    assert.equal(configMod.whatjobsConfig.getPublisherId("GB"), "gb-publisher-123");
    assert.equal(configMod.whatjobsConfig.getPublisherId("US"), "us-publisher-456");
    assert.equal(configMod.whatjobsConfig.getPublisherId("NG"), null);
    assert.equal(configMod.whatjobsConfig.isConfigured("CA"), true);
    assert.equal(configMod.whatjobsConfig.isConfigured("GB"), true);
    assert.equal(configMod.whatjobsConfig.isConfigured("US"), true);
    assert.equal(configMod.whatjobsConfig.isConfigured("NG"), false);
    assert.deepEqual(
      configMod.whatjobsConfig.getConfiguredCountries().sort(),
      ["CA", "GB", "US"],
    );
  } finally {
    restoreEnv();
  }
});

test("config: missing publisher IDs do not fall back to another country", () => {
  const { configMod } = freshModules({
    WHATJOBS_PUBLISHER_ID_CA: "8133",
  });

  try {
    assert.equal(configMod.whatjobsConfig.getPublisherId("CA"), "8133");
    assert.equal(configMod.whatjobsConfig.getPublisherId("GB"), null);
    assert.equal(configMod.whatjobsConfig.getPublisherId("US"), null);
    assert.equal(configMod.whatjobsConfig.getPublisherId("NG"), null);
    assert.deepEqual(configMod.whatjobsConfig.getConfiguredCountries(), ["CA"]);
  } finally {
    restoreEnv();
  }
});

test("client: per-country search uses correct publisher ID and visitor IP/UA", async () => {
  const { configMod, clientMod } = freshModules({
    WHATJOBS_PUBLISHER_ID_CA: "8133",
    WHATJOBS_PUBLISHER_ID_GB: "gb-123",
    WHATJOBS_PUBLISHER_ID_US: "us-456",
  });

  const countryPublishersSeen = [];
  const fetch = createMockFetch([
    {
      match: (u, publisher) => publisher === "8133",
      response: () => {
        countryPublishersSeen.push({ country: "CA", publisher: "8133" });
        return new Response(
          JSON.stringify({
            data: [{ title: "Software Engineer", company: "CA Corp", snippet: "<p>CA job</p>", location: "Toronto", url: "https://en-ca.whatjobs.com/pub_api__cpl__ca-1__8133", job_type: "full-time", age_days: 1 }],
            total: 1,
            per_page: 10,
          }),
          { headers: { "content-type": "application/json" } },
        );
      },
    },
    {
      match: (u, publisher) => publisher === "gb-123",
      response: () => {
        countryPublishersSeen.push({ country: "GB", publisher: "gb-123" });
        return new Response(
          JSON.stringify({
            data: [{ title: "Developer", company: "UK Ltd", snippet: "<p>UK job</p>", location: "London", url: "https://en-gb.whatjobs.com/pub_api__cpl__gb-1__gb-123", job_type: "contract", age_days: 2 }],
            total: 1,
            per_page: 10,
          }),
          { headers: { "content-type": "application/json" } },
        );
      },
    },
    {
      match: (u, publisher) => publisher === "us-456",
      response: () => {
        countryPublishersSeen.push({ country: "US", publisher: "us-456" });
        return new Response(
          JSON.stringify({
            data: [{ title: "Engineer", company: "US Inc", snippet: "<p>US job</p>", location: "New York", url: "https://en-us.whatjobs.com/pub_api__cpl__us-1__us-456", job_type: "full-time", age_days: 3 }],
            total: 1,
            per_page: 10,
          }),
          { headers: { "content-type": "application/json" } },
        );
      },
    },
  ]);

  try {
    // Nigerian visitor searching Canadian jobs - uses CA publisher ID (8133), not NG
    const caResult = await clientMod.whatjobsClient.searchJobs("CA", {
      headers: new Headers({
        "CF-Connecting-IP": "41.200.10.5",
        "User-Agent": "Mozilla/5.0 (Nigeria)",
      }),
    });

    assert.equal(caResult.publisherId, "8133");
    assert.equal(caResult.response.data[0].title, "Software Engineer");

    // Verify the request used CA publisher ID and Nigerian visitor IP
    const caCall = fetch.calls.find((c) => c.url.includes("publisher=8133"));
    assert.ok(caCall, "CA publisher ID request should exist");
    assert.ok(
      caCall.url.includes("user_ip=41.200.10.5"),
      "Visitor IP should be included",
    );
    assert.ok(
      caCall.url.includes("user_agent="),
      "User agent should be included",
    );

    // Unconfigured country (NG) should fail safely - no fallback to CA
    try {
      await clientMod.whatjobsClient.searchJobs("NG", {});
      assert.fail("Should have thrown for unconfigured country");
    } catch (e) {
      assert.ok(
        e.message.includes("not configured for country"),
        "Should error on unconfigured country without fallback",
      );
    }

    // UK search uses UK publisher ID, not CA's
    const ukResult = await clientMod.whatjobsClient.searchJobs("GB", {
      headers: new Headers({ "CF-Connecting-IP": "1.2.3.4" }),
    });
    assert.equal(ukResult.publisherId, "gb-123");
    assert.equal(ukResult.response.data[0].title, "Developer");

    // US search uses US publisher ID
    const usResult = await clientMod.whatjobsClient.searchJobs("US", {
      headers: new Headers({ "CF-Connecting-IP": "5.6.7.8" }),
    });
    assert.equal(usResult.publisherId, "us-456");
    assert.equal(usResult.response.data[0].title, "Engineer");

    // Verify each country used its own publisher ID - no cross-country usage
    const publishers = fetch.calls.map((c) => {
      const u = new URL(c.url);
      return u.searchParams.get("publisher");
    });
    assert.ok(publishers.includes("8133"), "CA publisher used");
    assert.ok(publishers.includes("gb-123"), "GB publisher used");
    assert.ok(publishers.includes("us-456"), "US publisher used");

    // Canadian visitor IP should NOT determine publisher ID - US search uses US publisher
    const usCall = fetch.calls.find((c) => c.url.includes("publisher=us-456"));
    assert.ok(usCall, "US publisher ID should be used for US search");
    assert.ok(
      usCall.url.includes("user_ip=5.6.7.8"),
      "Actual visitor IP should be used, not derived from target country",
    );
  } finally {
    fetch.restore();
    restoreEnv();
  }
});

test("client: All Countries queries every enabled configured country", async () => {
  const { configMod, clientMod } = freshModules({
    WHATJOBS_PUBLISHER_ID_CA: "8133",
    WHATJOBS_PUBLISHER_ID_GB: "gb-123",
    WHATJOBS_PUBLISHER_ID_US: "us-456",
  });

  const fetch = createMockFetch([
    {
      match: () => true,
      response: () =>
        new Response(
          JSON.stringify({
            data: [{ title: "Job", company: "Co", snippet: "<p>desc</p>", location: "City", url: "https://example.com/pub_api__cpl__1__8133" }],
            total: 1,
            per_page: 10,
          }),
          { headers: { "content-type": "application/json" } },
        ),
    },
  ]);

  try {
    // Config should see all three countries
    assert.deepEqual(
      configMod.whatjobsConfig.getConfiguredCountries().sort(),
      ["CA", "GB", "US"],
    );

    // searchAllCountries should not throw and return a valid structured result
    const result = await clientMod.whatjobsClient.searchAllCountries({});
    assert.ok(result, "Should return a result");
    assert.ok(Array.isArray(result.results), "Should have results array");
    assert.ok(typeof result.successfulCountries === "number");
    assert.ok(typeof result.failedCountries === "number");
    assert.equal(
      result.successfulCountries + result.failedCountries,
      result.results.length,
      "successful + failed should equal total results",
    );
  } finally {
    fetch.restore();
    restoreEnv();
  }
});

test("client: partial API failures do not destroy successful country results", async () => {
  const { configMod, clientMod } = freshModules({
    WHATJOBS_PUBLISHER_ID_CA: "8133",
    WHATJOBS_PUBLISHER_ID_GB: "gb-123",
    WHATJOBS_PUBLISHER_ID_US: "us-456",
  });

  const fetch = createMockFetch([
    {
      match: (u, publisher) => publisher === "8133",
      response: () =>
        new Response(
          JSON.stringify({
            data: [{ title: "CA Job", company: "CA Corp", snippet: "<p>CA job</p>", location: "Toronto", url: "https://en-ca.whatjobs.com/pub_api__cpl__ca-1__8133", job_type: "full-time", age_days: 1 }],
            total: 1,
            per_page: 10,
          }),
          { headers: { "content-type": "application/json" } },
        ),
    },
    {
      match: (u, publisher) => publisher === "gb-123",
      response: () =>
        new Response("Internal Server Error", {
          status: 500,
          headers: { "content-type": "text/plain" },
        }),
    },
    {
      match: (u, publisher) => publisher === "us-456",
      response: () =>
        new Response(
          JSON.stringify({
            data: [{ title: "US Job", company: "US Inc", snippet: "<p>US job</p>", location: "New York", url: "https://en-us.whatjobs.com/pub_api__cpl__us-1__us-456", job_type: "full-time", age_days: 3 }],
            total: 1,
            per_page: 10,
          }),
          { headers: { "content-type": "application/json" } },
        ),
    },
  ]);

  try {
    const result = await clientMod.whatjobsClient.searchAllCountries({});

    // CA and US should succeed, GB should fail
    assert.equal(result.successfulCountries, 2);
    assert.equal(result.failedCountries, 1);
    assert.equal(result.hasErrors, true);
    assert.equal(result.totalJobs, 2);

    const caResult = result.results.find((r) => r.countryCode === "CA");
    const gbResult = result.results.find((r) => r.countryCode === "GB");
    const usResult = result.results.find((r) => r.countryCode === "US");

    assert.ok(caResult.success, "CA should succeed");
    assert.equal(caResult.jobs[0].title, "CA Job");

    assert.ok(!gbResult.success, "GB should fail");
    assert.ok(gbResult.error, "GB should have an error message");

    assert.ok(usResult.success, "US should succeed");
    assert.equal(usResult.jobs[0].title, "US Job");

    // GB failure should not prevent CA and US results
    const titles = result.results
      .filter((r) => r.success)
      .map((r) => r.jobs.map((j) => j.title))
      .flat();
    assert.deepEqual(titles.sort(), ["CA Job", "US Job"]);
  } finally {
    fetch.restore();
    restoreEnv();
  }
});

test("client: All Countries with no configured publishers returns empty safely", async () => {
  const { configMod, clientMod } = freshModules({});

  try {
    const result = await clientMod.whatjobsClient.searchAllCountries({});

    assert.equal(result.successfulCountries, 0);
    assert.equal(result.failedCountries, 0);
    assert.equal(result.totalJobs, 0);
    assert.equal(result.hasErrors, false);
    assert.deepEqual(result.results, []);
  } finally {
    restoreEnv();
  }
});

test("normalizer: preserves source country and publisher ID for cross-country jobs", () => {
  const { normalizeWhatJobsJob } = require("../src/lib/integrations/whatjobs/normalizer");

  // Nigerian visitor viewing Canadian job
  const caJob = normalizeWhatJobsJob(
    {
      title: "Software Engineer",
      company: "CA Corp",
      snippet: "<p>Build great things</p>",
      location: "Toronto, ON",
      url: "https://en-ca.whatjobs.com/pub_api__cpl__123__8133",
      job_type: "full-time",
      age_days: 1,
    },
    "CA",
    "8133",
  );

  assert.equal(caJob.sourceCountry, "CA");
  assert.equal(caJob.sourcePublisherId, "8133");
  assert.equal(caJob.externalId, "123");
  assert.equal(caJob.rawData.sourceCountry, "CA");
  assert.equal(caJob.rawData.sourcePublisherId, "8133");
  assert.equal(caJob.rawData.sourceProvider, "whatjobs");

  // Canadian viewer viewing Nigerian job - source country preserved as NG
  const ngJob = normalizeWhatJobsJob(
    {
      title: "Developer",
      company: "NG Corp",
      snippet: "<p>NG job</p>",
      location: "Lagos",
      url: "https://en-ng.whatjobs.com/pub_api__cpl__456__ng-789",
      job_type: "full-time",
      age_days: 1,
    },
    "NG",
    "ng-789",
  );

  assert.equal(ngJob.sourceCountry, "NG");
  assert.equal(ngJob.sourcePublisherId, "ng-789");
  assert.equal(ngJob.externalId, "456");
  assert.equal(ngJob.country, "NG");

  // UK job
  const gbJob = normalizeWhatJobsJob(
    {
      title: "Engineer",
      company: "UK Ltd",
      snippet: "<p>UK job</p>",
      location: "London",
      url: "https://en-gb.whatjobs.com/pub_api__cpl__789__gb-123",
      job_type: "full-time",
      age_days: 1,
    },
    "GB",
    "gb-123",
  );

  assert.equal(gbJob.sourceCountry, "GB");
  assert.equal(gbJob.sourcePublisherId, "gb-123");
});
