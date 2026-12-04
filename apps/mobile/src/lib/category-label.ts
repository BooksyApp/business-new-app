import type { BizCategory } from './api-onboard';

/** Readable fallback for a raw stored key: "hair_salon" -> "Hair salon". */
export function readableCategory(raw: string | null | undefined): string {
  const s = (raw ?? '').trim().replace(/[_-]+/g, ' ');
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

const norm = (v: string | null | undefined) => (v ?? '').trim().toLowerCase();

/** The catalogue entry for a stored category (matched by lower-cased name or slug), if any. */
export function findCategory(cats: BizCategory[] | null | undefined, raw: string | null | undefined): BizCategory | undefined {
  const k = norm(raw);
  if (!k) return undefined;
  return (cats ?? []).find((c) => norm(c.name) === k || norm(c.slug) === k);
}

/** Translated display name for a stored category; never throws, falls back to a readable form when the catalogue is missing. */
export function categoryLabel(cats: BizCategory[] | null | undefined, raw: string | null | undefined): string {
  const c = findCategory(cats, raw);
  return c?.label || c?.name || readableCategory(raw);
}
