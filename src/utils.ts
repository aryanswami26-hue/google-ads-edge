/**
 * "123-456-7890" or 1234567890 → "1234567890". Throws on anything that is not 10 digits.
 *
 * @example
 * normalizeCustomerId("123-456-7890"); // "1234567890"
 */
export function normalizeCustomerId(id: string | number): string {
  const digits = String(id).replace(/-/g, "").trim();
  if (!/^\d{10}$/.test(digits)) {
    throw new TypeError(`Invalid Google Ads customer ID "${id}": expected 10 digits`);
  }
  return digits;
}

/**
 * Converts a micros amount (as number or string, as the REST API returns int64) to units.
 *
 * @example
 * fromMicros("1500000"); // 1.5
 */
export function fromMicros(micros: number | string | bigint | null | undefined): number {
  if (micros === null || micros === undefined || micros === "") return 0;
  return Number(micros) / 1_000_000;
}

/**
 * Converts units to micros, rounded to an integer.
 *
 * @example
 * toMicros(2.345); // 2345000
 */
export function toMicros(units: number): number {
  return Math.round(units * 1_000_000);
}
