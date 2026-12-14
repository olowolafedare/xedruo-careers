import { inflateSync, inflateRawSync } from "node:zlib";

export const MAX_EXTRACTED_RESUME_CHARS = 50000;

const MIME_PDF = "application/pdf";
const MIME_DOC = "application/msword";
const MIME_DOCX =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function normalizeText(value: string) {
  return value
    .replace(/[\p{Cc}\p{Cf}]/gu, (character) =>
      character === "\n" || character === "\r" || character === "\t"
        ? character
        : " ",
    )
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_EXTRACTED_RESUME_CHARS);
}

function decodePdfStringLiteral(raw: string) {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch !== "\\") {
      out += ch;
      continue;
    }
    const next = raw[++i];
    if (next === undefined) break;
    if (next === "n") out += "\n";
    else if (next === "r") out += "\r";
    else if (next === "t") out += "\t";
    else if (next === "b") out += "\b";
    else if (next === "f") out += "\f";
    else if (next === "(" || next === ")" || next === "\\") out += next;
    else if (next >= "0" && next <= "7") {
      let octal = next;
      for (let j = 0; j < 2; j++) {
        const peek = raw[i + 1];
        if (peek && peek >= "0" && peek <= "7") {
          octal += peek;
          i++;
        } else break;
      }
      out += String.fromCharCode(Number.parseInt(octal, 8));
    } else if (next === "\n") {
      // Line continuation.
    } else if (next === "\r") {
      if (raw[i + 1] === "\n") i++;
    } else {
      out += next;
    }
  }
  return out;
}

function decodePdfHexString(rawHex: string) {
  const hex = rawHex.replace(/\s+/g, "");
  if (hex.length < 2) return "";
  const bytes: number[] = [];
  for (let i = 0; i + 1 < hex.length; i += 2) {
    bytes.push(Number.parseInt(hex.slice(i, i + 2), 16));
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    let out = "";
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    }
    return out;
  }
  return Buffer.from(bytes).toString("latin1");
}

function extractPdfTextRuns(content: string) {
  const runs: string[] = [];
  let i = 0;
  while (i < content.length) {
    const ch = content[i];
    if (ch === "(") {
      let depth = 1;
      let j = i + 1;
      let raw = "";
      while (j < content.length && depth > 0) {
        const c = content[j];
        if (c === "\\") {
          raw += c + (content[j + 1] ?? "");
          j += 2;
          continue;
        }
        if (c === "(") depth++;
        else if (c === ")") {
          depth--;
          if (depth === 0) break;
        }
        raw += c;
        j++;
      }
      runs.push(decodePdfStringLiteral(raw));
      i = j + 1;
      continue;
    }
    if (ch === "<" && content[i + 1] !== "<") {
      const end = content.indexOf(">", i + 1);
      if (end > i) {
        const hex = content.slice(i + 1, end);
        if (/^[0-9a-fA-F\s]+$/.test(hex) && hex.replace(/\s+/g, "").length >= 4) {
          runs.push(decodePdfHexString(hex));
        }
        i = end + 1;
        continue;
      }
    }
    if (content.startsWith("Td", i) || content.startsWith("TD", i) || content.startsWith("T*", i)) {
      runs.push("\n");
    }
    i++;
  }
  return runs.join("");
}

function extractPdfTextLegacy(bytes: Buffer) {
  const latin = bytes.toString("latin1");
  const parts: string[] = [];
  let cursor = 0;
  while (cursor < latin.length) {
    const start = latin.indexOf("stream", cursor);
    if (start < 0) break;
    const dictStart = Math.max(0, latin.lastIndexOf("<<", start));
    const dict = latin.slice(dictStart, start);
    let dataStart = start + "stream".length;
    if (latin[dataStart] === "\r") dataStart++;
    if (latin[dataStart] === "\n") dataStart++;
    const end = latin.indexOf("endstream", dataStart);
    if (end < 0) break;
    const streamBytes = bytes.subarray(dataStart, end);
    cursor = end + "endstream".length;

    let text: string | null = null;
    if (dict.includes("FlateDecode")) {
      try {
        text = extractPdfTextRuns(inflateSync(streamBytes).toString("latin1"));
      } catch {
        text = null;
      }
    }
    if (text === null) {
      const raw = streamBytes.toString("latin1");
      if (raw.includes("BT") && (raw.includes("Tj") || raw.includes("TJ"))) {
        text = extractPdfTextRuns(raw);
      }
    }
    if (text && text.trim()) parts.push(text);
  }
  if (!parts.length) {
    const whole = extractPdfTextRuns(latin);
    if (whole.trim()) parts.push(whole);
  }
  return parts.join("\n");
}

function hasReadableText(text: string) {
  const meaningfulCharacters = (text.match(/[\p{L}\p{N}]/gu) ?? []).length;
  const controlCharacters = (text.match(/[\p{Cc}\p{Cf}]/gu) ?? []).length;
  return meaningfulCharacters > 0 && controlCharacters / Math.max(text.length, 1) <= 0.02;
}

async function extractPdfTextWithPdfJs(bytes: Buffer) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    disableFontFace: true,
    useSystemFonts: true,
    isEvalSupported: false,
  });
  const document = await loadingTask.promise;
  const parts: string[] = [];
  let length = 0;

  try {
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      for (const item of content.items) {
        if (!("str" in item) || !item.str) continue;
        const separator = item.hasEOL ? "\n" : " ";
        const remaining = MAX_EXTRACTED_RESUME_CHARS - length;
        if (remaining <= 0) break;
        const part = `${item.str}${separator}`.slice(0, remaining);
        parts.push(part);
        length += part.length;
      }
      if (length >= MAX_EXTRACTED_RESUME_CHARS) break;
    }
  } finally {
    await document.destroy();
  }

  return parts.join("").slice(0, MAX_EXTRACTED_RESUME_CHARS);
}

async function extractPdfText(bytes: Buffer) {
  let pdfJsText = "";
  try {
    pdfJsText = await extractPdfTextWithPdfJs(bytes);
  } catch (error) {
    const legacyText = extractPdfTextLegacy(bytes);
    if (hasReadableText(legacyText)) {
      console.warn("resume_pdfjs_parse_failed", JSON.stringify({
        errorName: error instanceof Error ? error.name : "UnknownError",
        legacyFallbackUsed: true,
      }));
      return normalizeText(legacyText);
    }
    if (legacyText) {
      console.warn("resume_pdf_text_unreadable", JSON.stringify({
        errorName: error instanceof Error ? error.name : "UnknownError",
        legacyFallbackUsed: false,
      }));
      return "";
    }

    console.warn("resume_pdf_extract_failed", JSON.stringify({
      errorName: error instanceof Error ? error.name : "UnknownError",
      legacyFallbackUsed: false,
    }));
    return "";
  }

  if (hasReadableText(pdfJsText)) return normalizeText(pdfJsText);

  const legacyText = extractPdfTextLegacy(bytes);
  if (hasReadableText(legacyText)) return normalizeText(legacyText);
  return "";
}

function zipEntries(bytes: Buffer) {
  const entries = new Map<string, Buffer>();
  // Find End Of Central Directory record.
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0; i--) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return entries;

  const count = bytes.readUInt16LE(eocd + 10);
  let offset = bytes.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (
      bytes[offset] !== 0x50 ||
      bytes[offset + 1] !== 0x4b ||
      bytes[offset + 2] !== 0x01 ||
      bytes[offset + 3] !== 0x02
    ) {
      break;
    }
    const method = bytes.readUInt16LE(offset + 10);
    const compressedSize = bytes.readUInt32LE(offset + 20);
    const nameLen = bytes.readUInt16LE(offset + 28);
    const extraLen = bytes.readUInt16LE(offset + 30);
    const commentLen = bytes.readUInt16LE(offset + 32);
    const localOffset = bytes.readUInt32LE(offset + 42);
    const name = bytes
      .subarray(offset + 46, offset + 46 + nameLen)
      .toString("utf8");

    if (bytes[localOffset] === 0x50 && bytes[localOffset + 1] === 0x4b) {
      const localNameLen = bytes.readUInt16LE(localOffset + 26);
      const localExtraLen = bytes.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      const compressed = bytes.subarray(dataStart, dataStart + compressedSize);
      try {
        if (method === 8) entries.set(name, inflateRawSync(compressed));
        else if (method === 0) entries.set(name, Buffer.from(compressed));
      } catch {
        // Skip unreadable entries.
      }
    }
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function decodeXmlEntities(value: string) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10)),
    )
    .replace(/&amp;/g, "&");
}

function extractDocxText(bytes: Buffer) {
  const entries = zipEntries(bytes);
  const xml =
    entries.get("word/document.xml")?.toString("utf8") ??
    [...entries.values()]
      .find((value) => value.subarray(0, 5).toString("utf8") === "<?xml")
      ?.toString("utf8") ??
    "";
  if (!xml) return "";
  const withBreaks = xml
    .replace(/<w:tab[^>]*>/g, "\t")
    .replace(/<w:br[^>]*>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<\/w:tr>/g, "\n")
    .replace(/<\/w:tc>/g, " | ")
    .replace(/<[^>]+>/g, "");
  return decodeXmlEntities(withBreaks)
    .split("\n")
    .map((line) => line.replace(/[ \t]{2,}/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

function extractLegacyDocText(bytes: Buffer) {
  const runs: string[] = [];
  const printable = (code: number) =>
    code === 9 || code === 10 || code === 13 || (code >= 32 && code <= 126);

  let current = "";
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const code = bytes[i] | (bytes[i + 1] << 8);
    if (printable(code)) {
      current += String.fromCharCode(code);
    } else {
      if (current.trim().length >= 4) runs.push(current.trim());
      current = "";
    }
  }
  if (current.trim().length >= 4) runs.push(current.trim());

  let ascii = "";
  for (const byte of bytes) {
    if (byte === 9 || (byte >= 32 && byte <= 126)) ascii += String.fromCharCode(byte);
    else {
      if (ascii.trim().length >= 6) runs.push(ascii.trim());
      ascii = "";
    }
  }
  if (ascii.trim().length >= 6) runs.push(ascii.trim());

  return [...new Set(runs)].join("\n");
}

/**
 * Extracts plain text from a resume stored by HIREUO, server-side.
 * Supports PDF (text-based), DOCX, legacy DOC (best-effort strings), and TXT.
 * Scanned/image-only PDFs return empty text so callers can degrade gracefully.
 */
export async function extractResumeText(bytes: Buffer, mimeType: string): Promise<string> {
  const mime = mimeType.trim().toLowerCase();
  let text = "";

  if (mime === MIME_PDF || bytes.subarray(0, 5).toString("ascii") === "%PDF-") {
    text = await extractPdfText(bytes);
  } else if (mime === MIME_DOCX || (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    text = extractDocxText(bytes);
  } else if (mime === MIME_DOC) {
    text = extractLegacyDocText(bytes);
  } else if (mime === "text/plain" || mime === "") {
    text = bytes.toString("utf8");
  } else {
    text = extractLegacyDocText(bytes);
  }

  return normalizeText(text);
}

export function truncateForPrompt(value: string, maxChars: number) {
  const text = value.trim();
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars)}\n[CV text truncated for this request]`;
}
