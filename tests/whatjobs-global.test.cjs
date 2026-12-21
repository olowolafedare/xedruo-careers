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
            jobs: [{ id: "wj-ca-1", title: "Software Engineer", company: "CA Corp", description: "CA job", location: "Toronto", url: "https://en-ca.whatjobs.com/job/1" }],
            has_more: false,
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
            jobs: [{ id: "wj-gb-1", title: "Developer", company: "UK Ltd", description: "UK job", location: "London", url: "https://en-gb.whatjobs.com/job/1" }],
            has_more: false,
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
            jobs: [{ id: "wj-us-1", title: "Engineer", company: "US Inc", description: "US job", location: "New York", url: "https://en-us.whatjobs.com/job/1" }],
            has_more: false,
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
    assert.equal(caResult.response.jobs[0].title, "Software Engineer");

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
    assert.equal(ukResult.response.jobs[0].title, "Developer");

    // US search uses US publisher ID
    const usResult = await clientMod.whatjobsClient.searchJobs("US", {
      headers: new Headers({ "CF-Connecting-IP": "5.6.7.8" }),
    });
    assert.equal(usResult.publisherId, "us-456");
    assert.equal(usResult.response.jobs[0].title, "Engineer");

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

  const countryOrder = [];
  const fetch = createMockFetch([
    {
      match: (u, publisher) => publisher === "8133",
      response: (u) => {
        countryOrder.push({ country: "CA", publisher });
        return new Response(
          JSON.stringify({
            jobs: [{ id: "wj-ca-1", title: "CA Job", company: "CA Corp", description: "CA job", location: "Toronto", url: "https://en-ca.whatjobs.com/job/1" }],
            has_more: false,
          }),
          { headers: { "content-type": "application/json" } },
        );
      },
    },
    {
      match: (u, publisher) => publisher === "gb-123",
      response: (u) => {
        countryOrder.push({ country: "GB", publisher });
        return new Response(
          JSON.stringify({
            jobs: [{ id: "wj-gb-1", title: "GB Job", company: "UK Ltd", description: "UK job", location: "London", url: "https://en-gb.whatjobs.com/job/1" }],
            has_more: false,
          }),
          { headers: { "content-type": "application/json" } },
        );
      },
    },
    {
      match: (u, publisher) => publisher === "us-456",
      response: (u) => {
        countryOrder.push({ country: "US", publisher });
        return new Response(
          JSON.stringify({
            jobs: [{ id: "wj-us-1", title: "US Job", company: "US Inc", description: "US job", location: "New York", url: "https://en-us.whatjobs.com/job/1" }],
            has_more: false,
          }),
          { headers: { "content-type": "application/json" } },
        );
      },
    },
  ]);

  try {
    // Verify config has the expected countries before searching
    const configuredBefore = configMod.whatjobsConfig.getConfiguredCountries();
    assert.deepEqual(
      configuredBefore.sort(),
      ["CA", "GB", "US"],
      "Config should have CA, GB, US before search",
    );

    const result = await clientMod.whatjobsClient.searchAllCountries({});

    // All three countries should be queried successfully
    assert.equal(result.successfulCountries, 3);
    assert.equal(result.failedCountries, 0);
    assert.equal(result.totalJobs, 3);
    assert.equal(result.hasErrors, false);

    // Each country should have used its own publisher ID
    const caResult = result.results.find((r) => r.countryCode === "CA");
    const gbResult = result.results.find((r) => r.countryCode === "GB");
    const usResult = result.results.find((r) => r.countryCode === "US");

    assert.ok(caResult, "CA result should exist");
    assert.equal(caResult.publisherId, "8133");
    assert.equal(caResult.jobs[0].title, "CA Job");

    assert.ok(gbResult, "GB result should exist");
    assert.equal(gbResult.publisherId, "gb-123");
    assert.equal(gbResult.jobs[0].title, "GB Job");

    assert.ok(usResult, "US result should exist");
    assert.equal(usResult.publisherId, "us-456");
    assert.equal(usResult.jobs[0].title, "US Job");

    // Verify each country's request used the correct publisher ID
    assert.equal(countryOrder.length, 3);
    assert.equal(countryOrder.find((c) => c.country === "CA").publisher, "8133");
    assert.equal(countryOrder.find((c) => c.country === "GB").publisher, "gb-123");
    assert.equal(countryOrder.find((c) => c.country === "US").publisher, "us-456");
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
            jobs: [{ id: "wj-ca-1", title: "CA Job", company: "CA Corp", description: "CA job", location: "Toronto", url: "https://en-ca.whatjobs.com/job/1" }],
            has_more: false,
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
            jobs: [{ id: "wj-us-1", title: "US Job", company: "US Inc", description: "US job", location: "New York", url: "https://en-us.whatjobs.com/job/1" }],
            has_more: false,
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
      id: "wj-123",
      title: "Software Engineer",
      company: "CA Corp",
      description: "Build great things",
      location: "Toronto, ON",
      url: "https://en-ca.whatjobs.com/job/123",
    },
    "CA",
    "8133",
  );

  assert.equal(caJob.sourceCountry, "CA");
  assert.equal(caJob.sourcePublisherId, "8133");
  assert.equal(caJob.externalId, "wj-123");
  assert.equal(caJob.rawData.sourceCountry, "CA");
  assert.equal(caJob.rawData.sourcePublisherId, "8133");
  assert.equal(caJob.rawData.sourceProvider, "whatjobs");

  // Canadian viewer viewing Nigerian job - source country preserved as NG
  const ngJob = normalizeWhatJobsJob(
    {
      id: "wj-456",
      title: "Developer",
      company: "NG Corp",
      description: "NG job",
      location: "Lagos",
      url: "https://en-ng.whatjobs.com/job/456",
    },
    "NG",
    "ng-789",
  );

  assert.equal(ngJob.sourceCountry, "NG");
  assert.equal(ngJob.sourcePublisherId, "ng-789");
  assert.equal(ngJob.externalId, "wj-456");
  assert.equal(ngJob.country, "NG");

  // UK job
  const gbJob = normalizeWhatJobsJob(
    {
      id: "wj-789",
      title: "Engineer",
      company: "UK Ltd",
      description: "UK job",
      location: "London",
      url: "https://en-gb.whatjobs.com/job/789",
    },
    "GB",
    "gb-123",
  );

  assert.equal(gbJob.sourceCountry, "GB");
  assert.equal(gbJob.sourcePublisherId, "gb-123");
});
