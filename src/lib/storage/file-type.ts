/** What a file really is, from its first bytes. The name and the browser's word for it are not trusted. */
const kinds = {
  pdf: { mime: "application/pdf", extensions: ["pdf"], start: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  doc: { mime: "application/msword", extensions: ["doc"], start: [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1] },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", extensions: ["docx"], start: [0x50, 0x4b, 0x03, 0x04] },
  jpg: { mime: "image/jpeg", extensions: ["jpg", "jpeg"], start: [0xff, 0xd8, 0xff] },
  png: { mime: "image/png", extensions: ["png"], start: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
};

export function detectFileType(name: string, bytes: Uint8Array): { extension: string; mime: string } | null {
  const ending = name.split(".").pop()?.toLowerCase() ?? "";
  for (const [extension, { mime, extensions, start }] of Object.entries(kinds)) {
    if (extensions.includes(ending)) return start.every((byte, index) => bytes[index] === byte) ? { extension, mime } : null;
  }
  return null;
}
