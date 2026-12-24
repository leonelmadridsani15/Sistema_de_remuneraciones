function csvCell(value: unknown) {
  if (value === null || value === undefined) return '""';
  const raw = String(value).replace(/\u0000/g, "");
  const safe = typeof value === "number" || !/^[\s]*[=+\-@\t\r]/.test(raw)
    ? raw
    : `'${raw}`;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function toCsv(rows: readonly (readonly unknown[])[], delimiter = ",") {
  return rows.map((row) => row.map(csvCell).join(delimiter)).join("\r\n");
}
