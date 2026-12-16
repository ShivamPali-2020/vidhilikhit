/**
 * Download CSV for Insights' lists (docs/dashboard/SKILL.md → Insights): the
 * rows a number opens, as a file Excel and Google Sheets open as they are.
 * Made in the browser; nothing is sent anywhere. Pure, so it's tested.
 */

export type CsvCell = string | number | null | undefined;

/**
 * A cell as CSV: quoted when it holds a comma, quote or line break. A cell
 * that starts like a formula (`=`, `+`, `-`, `@`, tab or carriage return) gets
 * a leading `'`, so a name typed as `=HYPERLINK(…)` can't run in Excel.
 * Numbers stay numbers (a negative refund stays `-500`).
 */
export const csvCell = (cell: CsvCell): string => {
  if (cell === null || cell === undefined) return "";
  if (typeof cell === "number") return Number.isFinite(cell) ? String(cell) : "";
  const safe = /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** A whole file: a byte-order mark (so Excel reads ₹ and Devanagari names), the header row, then the rows, with Windows line ends. */
export const toCsv = (head: readonly string[], rows: readonly (readonly CsvCell[])[]): string =>
  `\uFEFF${[head, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;

/** A file name from a list's title and period: "Bookings · This month" → `bookings-this-month-2026-12-16.csv`. */
export const csvName = (title: string, day: string): string => {
  const words = title
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${words || "insights"}-${day}.csv`;
};
