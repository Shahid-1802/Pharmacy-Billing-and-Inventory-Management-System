/**
 * Returns Indian Financial Year string like "26-27" for dates from
 * 1 April 2026 to 31 March 2027.
 */
export function getIndianFY(dateInput = new Date()) {
  const date = new Date(dateInput);
  const year = date.getFullYear();
  const month = date.getMonth(); // 0-indexed: 0 = Jan, 3 = Apr
  const startYear = month >= 3 ? year : year - 1;
  const endYear = startYear + 1;
  return `${String(startYear).slice(-2)}-${String(endYear).slice(-2)}`;
}

/**
 * Returns midnight (00:00:00.000) local date for expiry checks.
 */
export function startOfDay(dateInput = new Date()) {
  const d = new Date(dateInput);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Returns end of day (23:59:59.999) for inclusive date range filters.
 */
export function endOfDay(dateInput = new Date()) {
  const d = new Date(dateInput);
  d.setHours(23, 59, 59, 999);
  return d;
}

/**
 * Parses a YYYY-MM-DD or YYYY-MM string into an expiry Date.
 * For YYYY-MM, uses the last day of that month (pharmacy convention).
 */
export function parseExpiryDate(input) {
  if (input instanceof Date) return input;
  const str = String(input || '').trim();
  if (/^\d{4}-\d{2}$/.test(str)) {
    const [year, month] = str.split('-').map(Number);
    return new Date(year, month, 0, 23, 59, 59, 999);
  }
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}
