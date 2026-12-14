/**
 * Normalizes an integer input string or number.
 * Strips out decimals and non-numeric characters.
 */
export function parseInteger(value: string | number | undefined | null): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const parsed = parseInt(String(value).replace(/[^\d.-]/g, ''), 10);
  if (isNaN(parsed)) return undefined;
  return parsed;
}

/**
 * Normalizes a decimal input string or number.
 */
export function parseDecimal(value: string | number | undefined | null): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const parsed = parseFloat(String(value).replace(/[^\d.-]/g, ''));
  if (isNaN(parsed)) return undefined;
  return parsed;
}

/**
 * Enforces numeric bounds on a value.
 */
export function clampNumeric(
  value: number | undefined,
  options?: { min?: number; max?: number }
): number | undefined {
  if (value === undefined) return undefined;
  let clamped = value;
  if (options?.min !== undefined) clamped = Math.max(clamped, options.min);
  if (options?.max !== undefined) clamped = Math.min(clamped, options.max);
  return clamped;
}

/**
 * Validates if the given string represents a valid numeric string, rejecting unintended scientific notation.
 */
export function isValidNumericInput(value: string, allowDecimal = true): boolean {
  if (value === '' || value === '-') return true; // allow intermediate typing states
  if (value.toLowerCase().includes('e')) return false; // reject 'e' for scientific notation

  const regex = allowDecimal ? /^-?\d*\.?\d*$/ : /^-?\d*$/;
  return regex.test(value);
}
