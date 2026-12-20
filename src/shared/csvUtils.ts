export function escapeCsvCell(val: string | number | null | undefined): string {
  const raw = val === null || val === undefined ? '' : String(val);
  const safe =
    typeof val !== 'number' && /^[=+\-@\t\r]/.test(raw)
      ? `'${raw}`
      : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}
