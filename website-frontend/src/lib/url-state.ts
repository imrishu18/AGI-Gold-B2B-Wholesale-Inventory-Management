export function buildQueryString(
  params: Record<string, string | number | boolean | undefined | null>,
  options?: {
    pageBounds?: { min: number; max?: number };
    limitBounds?: { min: number; max: number };
  }
): string {
  const searchParams = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') {
      continue;
    }

    let finalValue = String(value);

    if (key === 'page' && options?.pageBounds) {
      const page = parseInt(finalValue, 10);
      if (!isNaN(page)) {
        let clamped = Math.max(page, options.pageBounds.min);
        if (options.pageBounds.max !== undefined) {
          clamped = Math.min(clamped, options.pageBounds.max);
        }
        finalValue = String(clamped);
      }
    }

    if (key === 'limit' && options?.limitBounds) {
      const limit = parseInt(finalValue, 10);
      if (!isNaN(limit)) {
        const clamped = Math.min(Math.max(limit, options.limitBounds.min), options.limitBounds.max);
        finalValue = String(clamped);
      }
    }

    searchParams.append(key, finalValue);
  }

  const str = searchParams.toString();
  return str ? `?${str}` : '';
}
