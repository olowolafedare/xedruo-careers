/* eslint-disable @typescript-eslint/no-require-imports */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const { test, beforeEach } = require("node:test");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};

const schema = require("../src/features/jobs/schemas/job-schema.ts");
const COMPANY_ID = "11111111-1111-4111-8111-111111111111";
const JOB_ID = "22222222-2222-4222-8222-222222222222";
const state = {};

beforeEach(() => {
  Object.assign(state, {
    user: { account: { id: "account-1" } },
    memberships: [{ role: "recruiter" }],
    stillDraft: true,
    writes: [],
    categories: [],
    categoryFails: false,
  });
});

const db = {
  select: () => ({ from: () => ({ where: () => ({ limit: async () => state.memberships }) }) }),
  insert: () => ({
    values: (values) => ({
      onConflictDoUpdate: (conflict) => ({
        returning: async () => {
          state.writes.push({ values, conflict });
          return state.stillDraft
            ? [{ id: values.id, title: values.title, status: values.status ?? "draft" }]
            : [];
        },
      }),
    }),
  }),
};

const columns = new Proxy({}, { get: (_, name) => String(name) });
const mocks = {
  "next/server": { NextResponse: { json: (body, init) => Response.json(body, init) } },
  "drizzle-orm": {
    and: (...parts) => parts,
    eq: (column, value) => [column, value],
    sql: (strings, ...values) => ({ strings, values }),
  },
  "@/src/lib/db": { getDb: () => db },
  "@/src/lib/db/schema": { jobs: columns, companyMemberships: columns },
  "@/src/lib/auth/require-api-user": { requireApiUser: async () => state.user },
  "@/src/lib/auth/central-auth": { CentralAuthError: class extends Error {} },
  "@/src/lib/auth/central-auth-response": { withCentralAuthErrors: (handler) => handler },
  "@/src/features/jobs/schemas/job-schema": schema,
  "@/src/lib/ai/job-matching-service": { invalidateCompatibility: async () => 0 },
  "@/src/lib/admin/job-gate": { checkJobPublishing: async () => state.gate ?? { status: "published" } },
  "@/src/lib/job-categories-store": {
    setJobCategory: async (jobId, categoryId) => {
      if (state.categoryFails) throw new Error("database unavailable");
      state.categories.push([jobId, categoryId]);
    },
  },
};

const routeFile = path.resolve(__dirname, "../src/app/api/v1/jobs/[jobId]/route.ts");
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (parent?.filename === routeFile && Object.hasOwn(mocks, request)) return mocks[request];
  return originalLoad.call(this, request, parent, isMain);
};
const { PUT } = require(routeFile);
Module._load = originalLoad;

async function save(body, jobId = JOB_ID) {
  const response = await PUT(
    new Request(`https://hireuo.test/api/v1/jobs/${jobId}`, {
      method: "PUT",
      body: JSON.stringify({ organization_id: COMPANY_ID, ...body }),
    }),
    { params: Promise.resolve({ jobId }) },
  );
  return { status: response.status, payload: await response.json() };
}

const complete = {
  title: "Accountant",
  description: "Lead reporting.",
  employment_type: "full_time",
  workplace_type: "hybrid",
};

test("an unfinished form is saved as a draft without losing what was typed", async () => {
  const { status } = await save({ city: "Lagos", salary_min: "500", salary_max: "100", openings: "" });

  assert.equal(status, 200);
  const { values, conflict } = state.writes[0];
  assert.equal(values.id, JOB_ID);
  assert.equal(values.title, schema.UNTITLED_JOB);
  assert.equal(values.description, "");
  assert.equal(values.location, "Lagos");
  assert.equal(values.salaryMin, 500);
  assert.equal(values.salaryMax, null);
  assert.equal(values.openings, 1);
  assert.equal(values.status, undefined);
  assert.equal(values.publishedAt, undefined);
  assert.deepEqual(conflict.setWhere, [["companyId", COMPANY_ID], ["status", "draft"]]);
});

test("posting publishes the job for 30 days", async () => {
  const { status, payload } = await save({ ...complete, publish: true });

  assert.equal(status, 200);
  assert.equal(payload.job.status, "published");
  const { publishedAt, expiresAt } = state.writes[0].values;
  assert.equal(expiresAt - publishedAt, 30 * 24 * 60 * 60 * 1000);
});

test("posting rejects incomplete details", async () => {
  const { status, payload } = await save({ ...complete, description: " ", publish: true });

  assert.equal(status, 400);
  assert.deepEqual(payload.invalidFields, ["description"]);
  assert.equal(state.writes.length, 0);
});

test("a late auto-save cannot change a job that is no longer a draft", async () => {
  state.stillDraft = false;
  assert.equal((await save(complete)).status, 409);
});

test("saving needs a signed-in recruiter of that company", async () => {
  state.memberships = [{ role: "viewer" }];
  assert.equal((await save(complete)).status, 403);
  state.memberships = [];
  assert.equal((await save(complete)).status, 403);
  state.user = null;
  assert.equal((await save(complete)).status, 401);
  assert.equal(state.writes.length, 0);
});

test("a draft needs a real title and a description before it goes live", () => {
  assert.deepEqual(schema.missingForPublishing(complete), []);
  assert.deepEqual(
    schema.missingForPublishing({ title: schema.UNTITLED_JOB, description: "" }),
    ["a job title", "a job description"],
  );
});

test("the chosen category is saved with the job", async () => {
  const categoryId = "33333333-3333-4333-8333-333333333333";
  await save({ ...complete, category_id: categoryId, publish: true });
  assert.deepEqual(state.categories, [[JOB_ID, categoryId]]);
});

test("a missing or malformed category changes nothing", async () => {
  await save({ ...complete, publish: true });
  await save({ ...complete, category_id: "finance", publish: true });
  assert.deepEqual(state.categories, []);
});

test("a category problem does not stop a job from posting", async () => {
  state.categoryFails = true;
  const { status } = await save({
    ...complete, category_id: "33333333-3333-4333-8333-333333333333", publish: true,
  });
  assert.equal(status, 200);
});
