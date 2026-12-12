const assert = require("node:assert/strict");
const fs = require("node:fs");
const zlib = require("node:zlib");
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

const { extractResumeText } = require("../src/lib/ai/cv-text.ts");

function makePdf() {
  const stream = zlib.deflateSync(
    "BT /F1 12 Tf (Ada Lovelace) Tj T* (Backend Engineer) Tj ET",
  );
  const header = Buffer.from(
    "%PDF-1.4\n1 0 obj\n<< /Length " +
      stream.length +
      " /Filter /FlateDecode >>\nstream\n",
    "latin1",
  );
  return Buffer.concat([
    header,
    stream,
    Buffer.from("\nendstream\n%%EOF", "latin1"),
  ]);
}

function crc32() {
  return 0;
}

function makeDocx() {
  const xml =
    '<?xml version="1.0"?><w:document xmlns:w="x"><w:body>' +
    "<w:p><w:r><w:t>Ada Lovelace</w:t></w:r></w:p>" +
    "<w:p><w:r><w:t>Backend Engineer skilled in Node.js</w:t></w:r></w:p>" +
    "</w:body></w:document>";
  const name = Buffer.from("word/document.xml", "utf8");
  const data = zlib.deflateRawSync(Buffer.from(xml, "utf8"));

  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(crc32(), 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(Buffer.byteLength(xml), 22);
  local.writeUInt16LE(name.length, 26);

  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(crc32(), 16);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(Buffer.byteLength(xml), 24);
  central.writeUInt16LE(name.length, 28);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length + name.length, 12);
  eocd.writeUInt32LE(30 + name.length + data.length, 16);

  return Buffer.concat([
    local,
    name,
    data,
    central,
    name,
    eocd,
  ]);
}

test("extracts text from a FlateDecode PDF stream", () => {
  const text = extractResumeText(makePdf(), "application/pdf");
  assert.match(text, /Ada Lovelace/);
  assert.match(text, /Backend Engineer/);
});

test("extracts text from DOCX document.xml", () => {
  const text = extractResumeText(
    makeDocx(),
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
  assert.match(text, /Ada Lovelace/);
  assert.match(text, /Backend Engineer skilled in Node\.js/);
});

test("returns empty text for image-only PDF bytes without text operators", () => {
  const text = extractResumeText(
    Buffer.from("%PDF-1.4\n%%EOF", "latin1"),
    "application/pdf",
  );
  assert.equal(text, "");
});

test("decodes plain text resumes", () => {
  const text = extractResumeText(
    Buffer.from("Grace Hopper\nCompiler Engineer", "utf8"),
    "text/plain",
  );
  assert.match(text, /Grace Hopper/);
});
