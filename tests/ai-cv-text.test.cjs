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

function makeValidPdf(text) {
  const content = text
    ? `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`
    : "q Q";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let index = 0; index < objects.length; index++) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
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

test("extracts text from a standards-compliant PDF", async () => {
  const text = await extractResumeText(
    makeValidPdf("Ada Lovelace and Backend Engineer"),
    "application/pdf",
  );
  assert.match(text, /Ada Lovelace and Backend Engineer/);
  assert.doesNotMatch(text, /[\p{Cc}\p{Cf}]/u);
});

test("extracts text from DOCX document.xml", async () => {
  const text = await extractResumeText(
    makeDocx(),
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
  assert.match(text, /Ada Lovelace/);
  assert.match(text, /Backend Engineer skilled in Node\.js/);
});

test("returns empty text for image-only PDF bytes without text operators", async () => {
  const text = await extractResumeText(
    makeValidPdf(""),
    "application/pdf",
  );
  assert.equal(text, "");
});

test("decodes plain text resumes", async () => {
  const text = await extractResumeText(
    Buffer.from("Grace Hopper\nCompiler Engineer", "utf8"),
    "text/plain",
  );
  assert.match(text, /Grace Hopper/);
});
