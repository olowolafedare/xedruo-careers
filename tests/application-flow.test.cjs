const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};

function loadWithMocks(file, mocks) {
  const resolved = require.resolve(file);
  delete require.cache[resolved];
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (parent?.filename === resolved && Object.hasOwn(mocks, request)) {
      return mocks[request];
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    return require(resolved);
  } finally {
    Module._load = originalLoad;
  }
}

test("auth return destinations allow job application continuation but reject external paths", () => {
  const { getSafeAuthReturnTo } = require("../src/lib/auth/safe-return-to.ts");

  assert.equal(getSafeAuthReturnTo("/jobs/product-manager-123?apply=1"), "/jobs/product-manager-123?apply=1");
  assert.equal(
    getSafeAuthReturnTo("/applicant?next=%2Fjobs%2Frole-123%3Fapply%3D1"),
    "/applicant?next=%2Fjobs%2Frole-123%3Fapply%3D1",
  );
  assert.equal(getSafeAuthReturnTo("//attacker.example"), "/start");
  assert.equal(getSafeAuthReturnTo("/jobs/%2f%2fattacker"), "/start");
  assert.equal(getSafeAuthReturnTo("/jobs/role-123?next=https://attacker.example"), "/start");
  assert.equal(getSafeAuthReturnTo("/start"), "/start");
});

test("auth return destinations preserve dashboard and CV onboarding intent", () => {
  const { getSafeAuthReturnTo } = require("../src/lib/auth/safe-return-to.ts");

  assert.equal(getSafeAuthReturnTo("/candidate/dashboard"), "/candidate/dashboard");
  assert.equal(getSafeAuthReturnTo("/recruiter/dashboard"), "/recruiter/dashboard");
  assert.equal(getSafeAuthReturnTo("/applicant"), "/applicant");
  assert.equal(
    getSafeAuthReturnTo("/applicant?next=%2Fcandidate%2Fprofile"),
    "/applicant?next=%2Fcandidate%2Fprofile",
  );
  assert.equal(
    getSafeAuthReturnTo("/applicant?next=%2Fcandidate%2Fdashboard"),
    "/applicant?next=%2Fcandidate%2Fdashboard",
  );
  // External or protocol-relative nested destinations are rejected.
  assert.equal(getSafeAuthReturnTo("/applicant?next=https%3A%2F%2Fattacker.example"), "/start");
  assert.equal(getSafeAuthReturnTo("/applicant?next=%2F%2Fattacker.example"), "/start");
  assert.equal(getSafeAuthReturnTo("https://attacker.example"), "/start");
  assert.equal(getSafeAuthReturnTo("/\\attacker.example"), "/start");
  assert.equal(getSafeAuthReturnTo(undefined), "/start");
});

test("Google login transaction seals a sanitized return destination", () => {
  process.env.HIREUO_SESSION_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");
  const {
    createApplicationGoogleLoginTransaction,
    openApplicationGoogleLoginTransaction,
  } = require("../src/lib/auth/application-google-login-cookie.ts");

  const applicant = createApplicationGoogleLoginTransaction("/applicant");
  assert.equal(
    openApplicationGoogleLoginTransaction(applicant.sealed).returnTo,
    "/applicant",
  );

  const dashboard = createApplicationGoogleLoginTransaction("/candidate/dashboard");
  assert.equal(
    openApplicationGoogleLoginTransaction(dashboard.sealed).returnTo,
    "/candidate/dashboard",
  );

  const malicious = createApplicationGoogleLoginTransaction("//attacker.example/phish");
  assert.equal(
    openApplicationGoogleLoginTransaction(malicious.sealed).returnTo,
    "/start",
  );

  const none = createApplicationGoogleLoginTransaction();
  assert.equal(openApplicationGoogleLoginTransaction(none.sealed).returnTo, "/start");
});

test("post-auth destination sends completed candidates to their profile instead of onboarding", async () => {
  let onboardingCompleted = true;
  const schema = {
    candidateProfiles: {
      accountId: "candidateProfiles.accountId",
      onboardingCompleted: "candidateProfiles.onboardingCompleted",
    },
  };
  const db = {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => [{ onboardingCompleted }],
        }),
      }),
    }),
  };
  const { resolvePostAuthDestination } = loadWithMocks(
    "../src/lib/auth/post-auth-redirect.ts",
    {
      "../db": { getDb: () => db },
      "../db/schema": schema,
      "drizzle-orm": { eq: () => ({}) },
    },
  );

  // Completed candidate aiming at onboarding goes to their profile.
  assert.equal(
    await resolvePostAuthDestination("account-1", "/applicant"),
    "/candidate/profile",
  );
  // Incomplete candidate goes to CV onboarding.
  onboardingCompleted = false;
  assert.equal(
    await resolvePostAuthDestination("account-1", "/applicant"),
    "/applicant",
  );
  // Explicit destinations are preserved untouched.
  assert.equal(
    await resolvePostAuthDestination("account-1", "/candidate/dashboard"),
    "/candidate/dashboard",
  );
  assert.equal(
    await resolvePostAuthDestination("account-1", "/jobs/role-123?apply=1"),
    "/jobs/role-123?apply=1",
  );
  // No destination keeps legacy portal routing; external values fall back.
  assert.equal(await resolvePostAuthDestination("account-1", undefined), "/start");
  assert.equal(
    await resolvePostAuthDestination("account-1", "https://attacker.example"),
    "/start",
  );
});

test("application API rejects unauthenticated requests using the HIREUO session guard", async () => {
  const { POST } = loadWithMocks(
    "../src/app/api/v1/applications/route.ts",
    {
      "next/server": { NextResponse: { json: (body, init) => Response.json(body, init) } },
      "drizzle-orm": { and: () => ({}), desc: () => ({}), eq: () => ({}) },
      "@/src/lib/db": { getDb: () => { throw new Error("Database should not be queried"); } },
      "@/src/lib/db/schema": {},
      "@/src/lib/auth/require-api-user": { requireApiUser: async () => null },
      "@/src/lib/auth/central-auth-response": { withCentralAuthErrors: (handler) => handler },
    },
  );

  const response = await POST({ json: async () => ({ job_id: "job-id" }) });
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "Authentication required" });
});

test("application API requires a completed candidate profile after authenticating the session", async () => {
  const schema = {
    applications: { id: "application.id", jobId: "application.jobId", candidateAccountId: "application.accountId" },
    applicationStatusHistory: {},
    candidateProfiles: { accountId: "candidate.accountId", onboardingCompleted: "candidate.onboardingCompleted" },
    companyMemberships: {},
    jobs: { id: "job.id", title: "job.title", companyId: "job.companyId", status: "job.status", expiresAt: "job.expiresAt", applicationDeadline: "job.applicationDeadline" },
    notifications: {},
  };
  let inserted = false;
  const db = {
    select: () => {
      let table;
      const query = {
        from(value) {
          table = value;
          return query;
        },
        where() {
          return query;
        },
        limit: async () => {
          if (table === schema.jobs) {
            return [{
              id: "job-id",
              title: "Role",
              companyId: "company-id",
              status: "published",
              expiresAt: new Date(Date.now() + 60_000),
              applicationDeadline: null,
            }];
          }
          if (table === schema.candidateProfiles) return [];
          throw new Error("Unexpected table queried");
        },
      };
      return query;
    },
    insert: () => {
      inserted = true;
      throw new Error("Application must not be inserted");
    },
  };

  const { POST } = loadWithMocks(
    "../src/app/api/v1/applications/route.ts",
    {
      "next/server": { NextResponse: { json: (body, init) => Response.json(body, init) } },
      "drizzle-orm": { and: () => ({}), desc: () => ({}), eq: () => ({}) },
      "@/src/lib/db": { getDb: () => db },
      "@/src/lib/db/schema": schema,
      "@/src/lib/auth/require-api-user": {
        requireApiUser: async () => ({ account: { id: "account-id" } }),
      },
      "@/src/lib/auth/central-auth-response": { withCentralAuthErrors: (handler) => handler },
    },
  );

  const response = await POST({ json: async () => ({ job_id: "job-id" }) });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), {
    error: "Complete your candidate profile before applying.",
    code: "candidate_profile_required",
  });
  assert.equal(inserted, false);
});
