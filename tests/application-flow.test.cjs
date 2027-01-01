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
  assert.equal(getSafeAuthReturnTo("/jobs/product-manager-123/apply"), "/jobs/product-manager-123/apply");
  assert.equal(getSafeAuthReturnTo("/jobs/product-manager-123/other"), "/start");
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

function loadApplicationsRoute({ account, submit }) {
  const finished = [];
  const { POST } = loadWithMocks("../src/app/api/v1/applications/route.ts", {
    "next/server": {
      NextResponse: { json: (body, init) => Response.json(body, init) },
      after: (work) => finished.push(work),
    },
    "drizzle-orm": { desc: () => ({}), eq: () => ({}) },
    "@/src/lib/db": { getDb: () => { throw new Error("Database should not be queried"); } },
    "@/src/lib/db/schema": {},
    "@/src/lib/applications/deliver": { finishApplication: async () => undefined },
    "@/src/lib/applications/submit": { submitApplication: submit },
    "@/src/lib/auth/require-api-user": { requireApiUser: async () => account && { account } },
    "@/src/lib/auth/central-auth-response": { withCentralAuthErrors: (handler) => handler },
  });
  return { POST, finished };
}

test("application API rejects unauthenticated requests using the HIREUO session guard", async () => {
  const { POST } = loadApplicationsRoute({ account: null, submit: () => { throw new Error("Must not submit"); } });
  const response = await POST({ json: async () => ({ job_id: "job-id" }) });
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "Authentication required" });
});

test("application API passes refusals on and starts no delivery for them", async () => {
  const body = { error: "Complete your candidate profile before applying.", code: "candidate_profile_required" };
  const { POST, finished } = loadApplicationsRoute({ account: { id: "account-id" }, submit: async () => ({ status: 403, body }) });
  const response = await POST({ json: async () => ({ job_id: "job-id" }) });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), body);
  assert.equal(finished.length, 0);
});

test("application API answers first and delivers a saved application afterwards", async () => {
  const { POST, finished } = loadApplicationsRoute({
    account: { id: "account-id" },
    submit: async (accountId) => ({ status: 201, body: { application: { id: "application-id", accountId } } }),
  });
  const response = await POST({ json: async () => ({ job_id: "job-id" }) });
  assert.equal(response.status, 201);
  assert.equal((await response.json()).application.accountId, "account-id");
  assert.equal(finished.length, 1);
});
