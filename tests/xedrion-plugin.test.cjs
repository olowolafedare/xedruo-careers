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
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};

const pluginDir = path.resolve(__dirname, "../src/plugins/xedrion");
const state = { user: { account: { id: "account-1" } } };

const mocks = {
  "server-only": {},
  "next/server": {
    NextResponse: { json: (body, init) => Response.json(body, init) },
  },
  "@/src/lib/auth/require-api-user": {
    requireApiUser: async () => state.user,
  },
  "@/src/lib/auth/central-auth-response": {
    withCentralAuthErrors: (handler) => handler,
  },
};

function loadPlugin() {
  for (const key of Object.keys(require.cache)) {
    if (key.startsWith(pluginDir)) delete require.cache[key];
  }
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (Object.hasOwn(mocks, request) && parent?.filename?.startsWith(pluginDir)) {
      return mocks[request];
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    return {
      config: require(path.join(pluginDir, "config.ts")),
      features: require(path.join(pluginDir, "features.ts")),
      handler: require(path.join(pluginDir, "route-handler.ts")),
    };
  } finally {
    Module._load = originalLoad;
  }
}

const originalFetch = globalThis.fetch;
const originalEnv = { ...process.env };

afterEach(() => {
  globalThis.fetch = originalFetch;
  process.env = { ...originalEnv };
  state.user = { account: { id: "account-1" } };
});

function setEnv(values) {
  delete process.env.XEDRION_COMPANY_API_KEY;
  delete process.env.XEDRION_ENABLED;
  delete process.env.XEDRION_COMPANY_ASSISTANT_URL;
  Object.assign(process.env, values);
}

function jsonRequest(body) {
  return new Request("https://hireuo.test/api/v1/ai/job-description", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

async function callJobDescription(body) {
  const { features, handler } = loadPlugin();
  const post = handler.createXedrionFeatureHandler(features.jobDescriptionFeature);
  const response = await post(jsonRequest(body));
  return { status: response.status, payload: await response.json() };
}

test("plugin is off without a key and when XEDRION_ENABLED=false", () => {
  setEnv({});
  assert.equal(loadPlugin().config.isXedrionEnabled(), false);

  setEnv({ XEDRION_COMPANY_API_KEY: "secret-key" });
  assert.equal(loadPlugin().config.isXedrionEnabled(), true);

  setEnv({ XEDRION_COMPANY_API_KEY: "secret-key", XEDRION_ENABLED: "false" });
  assert.equal(loadPlugin().config.isXedrionEnabled(), false);
});

test("job description returns 503 and makes no call when the plugin is off", async () => {
  setEnv({});
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return Response.json({});
  };

  const { status, payload } = await callJobDescription({ title: "Accountant", prompt: "Tax" });

  assert.equal(status, 503);
  assert.match(payload.error, /not connected/);
  assert.equal(called, false);
});

test("job description requires sign-in", async () => {
  setEnv({ XEDRION_COMPANY_API_KEY: "secret-key" });
  state.user = null;

  const { status } = await callJobDescription({ title: "Accountant", prompt: "Tax" });

  assert.equal(status, 401);
});

test("job description rejects a missing title or notes", async () => {
  setEnv({ XEDRION_COMPANY_API_KEY: "secret-key" });

  const missing = await callJobDescription({ title: "Accountant" });
  assert.equal(missing.status, 400);

  const invalid = await callJobDescription("not json");
  assert.equal(invalid.status, 400);
});

test("job description sends the employer's notes to Xedrion and returns the draft", async () => {
  setEnv({ XEDRION_COMPANY_API_KEY: "secret-key" });
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return Response.json({ answer: "  Role summary...  " });
  };

  const { status, payload } = await callJobDescription({
    title: "Financial Accountant",
    prompt: "Tax and budgeting experience",
  });

  assert.equal(status, 200);
  assert.deepEqual(payload, { description: "Role summary..." });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://xedrion-ai.xedruo.com/api/company-assistant");
  assert.equal(calls[0].init.headers.authorization, "Bearer secret-key");
  const sent = JSON.parse(calls[0].init.body);
  assert.match(sent.query, /Job title: Financial Accountant/);
  assert.match(sent.query, /Employer's notes: Tax and budgeting experience/);
  assert.deepEqual(sent.conversation, []);
});

test("job description maps Xedrion failures to clear errors", async () => {
  setEnv({ XEDRION_COMPANY_API_KEY: "secret-key" });

  globalThis.fetch = async () => Response.json({ error: "Rate limited." }, { status: 429 });
  let result = await callJobDescription({ title: "Accountant", prompt: "Tax" });
  assert.equal(result.status, 429);
  assert.equal(result.payload.error, "Rate limited.");

  globalThis.fetch = async () => new Response("oops", { status: 500 });
  result = await callJobDescription({ title: "Accountant", prompt: "Tax" });
  assert.equal(result.status, 502);
  assert.equal(result.payload.error, "Xedrion AI could not generate the job description.");

  globalThis.fetch = async () => Response.json({ answer: "   " });
  result = await callJobDescription({ title: "Accountant", prompt: "Tax" });
  assert.equal(result.status, 502);
  assert.match(result.payload.error, /empty response/);

  globalThis.fetch = async () => {
    throw new Error("network down");
  };
  const originalError = console.error;
  console.error = () => {};
  try {
    result = await callJobDescription({ title: "Accountant", prompt: "Tax" });
  } finally {
    console.error = originalError;
  }
  assert.equal(result.status, 502);
  assert.match(result.payload.error, /write the description manually/);
});
