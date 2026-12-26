import { isNative } from "@/lib/site";

// A leading = + - @ would run as a formula when the file is opened in a spreadsheet.
const cell = (value: unknown) => {
  const text = String(value ?? "");
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

export const toCsv = (rows: unknown[][]) => rows.map((r) => r.map(cell).join(",")).join("\n");

export function downloadCsv(filename: string, rows: unknown[][]) {
  // The phone apps cannot download, so they offer the share sheet: save to Files, send, print.
  const file = new File([toCsv(rows)], filename, { type: "text/csv" });
  if (isNative() && navigator.canShare?.({ files: [file] })) return void navigator.share({ files: [file] }).catch(() => undefined);
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: filename });
  link.click();
  URL.revokeObjectURL(url);
}
