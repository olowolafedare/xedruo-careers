/** Text that starts like a formula is made plain, so a spreadsheet can't run what a user typed. */
function toCell(value: unknown) {
  if (value === null || value === undefined) return "";
  const text = value instanceof Date ? value.toISOString() : String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return "No rows\r\n";
  const columns = Object.keys(rows[0]);
  // The first character tells Excel that the file is UTF-8.
  return `\uFEFF${[columns, ...rows.map((row) => columns.map((column) => row[column]))].map((cells) => cells.map(toCell).join(",")).join("\r\n")}\r\n`;
}
