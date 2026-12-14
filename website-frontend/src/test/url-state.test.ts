import { describe, it, expect } from 'vitest';
import { buildQueryString } from '../lib/url-state';

describe('buildQueryString', () => {
  it('omits empty, null, or undefined values', () => {
    const result = buildQueryString({ a: '1', b: '', c: null, d: undefined, e: 0, f: false });
    expect(result).toBe('?a=1&e=0&f=false');
  });

  it('clamps page limits', () => {
    const result = buildQueryString(
      { page: 0, limit: 1000 },
      { pageBounds: { min: 1 }, limitBounds: { min: 10, max: 100 } }
    );
    expect(result).toBe('?page=1&limit=100');
  });

  it('returns empty string when no valid params', () => {
    const result = buildQueryString({ a: undefined, b: '' });
    expect(result).toBe('');
  });

  it('encodes safely', () => {
    const result = buildQueryString({ search: 'a b&c' });
    expect(result).toBe('?search=a+b%26c');
  });
});
