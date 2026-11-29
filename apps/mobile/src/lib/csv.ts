import { Share } from 'react-native';

/** RFC 4180 style CSV text from rows (quotes any cell with a comma, quote or newline). */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => { const s = v == null ? '' : String(v); return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return rows.map((r) => r.map(cell).join(',')).join('\n');
}

/** Opens the system share sheet with the CSV text (no file library in the app, so it travels as text). Resolves false when sharing failed. */
export async function shareCsv(title: string, rows: (string | number | null | undefined)[][]): Promise<boolean> {
  try { await Share.share({ title, message: toCsv(rows) }); return true; } catch { return false; }
}
