const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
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

function loadPostHandler() {
  const file = require.resolve("../src/app/api/v1/candidate/profile-picture/route.ts");
  delete require.cache[file];
  const mocks = {
    "next/server": {
      NextResponse: {
        json: (body, init) => Response.json(body, init),
      },
    },
    "drizzle-orm": { eq: () => ({}) },
    "@/src/lib/db": { getDb: () => ({}) },
    "@/src/lib/db/schema": { candidateProfiles: {} },
    "@/src/lib/auth/require-api-user": {
      requireApiUser: async () => ({ account: { id: "candidate-test-id" } }),
    },
    "@/src/lib/auth/central-auth": {
      CentralAuthError: class CentralAuthError extends Error {},
    },
    "@/src/lib/auth/central-auth-response": {
      withCentralAuthErrors: (handler) => (...args) => handler(...args),
    },
    "@/src/lib/storage/r2": {
      uploadProfilePicture: async () => {},
      createProfilePictureUrl: async () => "https://example.test/image",
      deleteProfilePicture: async () => {},
    },
  };
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (parent?.filename === file && Object.hasOwn(mocks, request)) {
      return mocks[request];
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    return require(file).POST;
  } finally {
    Module._load = originalLoad;
  }
}

async function postAndCapture(request) {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  try {
    const response = await loadPostHandler()(request);
    return { response, warnings };
  } finally {
    console.warn = originalWarn;
  }
}

test("profile picture upload reports invalid multipart content type safely", async () => {
  const { response, warnings } = await postAndCapture(
    new Request("https://hireuo.test/api/v1/candidate/profile-picture", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    }),
  );
  const payload = await response.json();

  assert.equal(response.status, 400);
  assert.equal(payload.code, "invalid_multipart_content_type");
  assert.equal(warnings[0][1].reason, payload.code);
  assert.equal(warnings[0][1].mediaType, "application/json");
});

test("profile picture upload reports a missing file field safely", async () => {
  const { response, warnings } = await postAndCapture(
    new Request("https://hireuo.test/api/v1/candidate/profile-picture", {
      method: "POST",
      body: new FormData(),
    }),
  );
  const payload = await response.json();

  assert.equal(response.status, 400);
  assert.equal(payload.code, "missing_or_non_file_profile_picture_field");
  assert.equal(warnings[0][1].expectedFieldPresent, false);
  assert.equal(warnings[0][1].receivedValueType, "missing");
});

test("profile picture upload identifies MIME and extension mismatches without logging filenames", async () => {
  const formData = new FormData();
  formData.append(
    "profilePicture",
    new Blob(["not image data"], { type: "image/png" }),
    "private-candidate-name.jpg",
  );
  const { response, warnings } = await postAndCapture(
    new Request("https://hireuo.test/api/v1/candidate/profile-picture", {
      method: "POST",
      body: formData,
    }),
  );
  const payload = await response.json();

  assert.equal(response.status, 400);
  assert.equal(payload.code, "file_mime_extension_mismatch");
  assert.equal(warnings[0][1].mimeType, "image/png");
  assert.equal(JSON.stringify(warnings).includes("private-candidate-name"), false);
});
