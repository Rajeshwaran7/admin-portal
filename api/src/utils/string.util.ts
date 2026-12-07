export function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeSku(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, '-');
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}
