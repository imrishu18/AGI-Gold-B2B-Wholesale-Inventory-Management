import { describe, it, expect } from 'vitest';
import { parseInteger, parseDecimal, clampNumeric, isValidNumericInput } from '../lib/numeric';

describe('Numeric Utilities', () => {
  describe('parseInteger', () => {
    it('parses valid integers', () => {
      expect(parseInteger('123')).toBe(123);
      expect(parseInteger(123)).toBe(123);
      expect(parseInteger('-123')).toBe(-123);
    });

    it('strips decimals', () => {
      expect(parseInteger('123.45')).toBe(123);
      expect(parseInteger(123.99)).toBe(123);
    });

    it('handles invalid inputs gracefully', () => {
      expect(parseInteger('abc')).toBeUndefined();
      expect(parseInteger('')).toBeUndefined();
      expect(parseInteger(null)).toBeUndefined();
      expect(parseInteger(undefined)).toBeUndefined();
    });
  });

  describe('parseDecimal', () => {
    it('parses valid decimals', () => {
      expect(parseDecimal('123.45')).toBe(123.45);
      expect(parseDecimal(123.45)).toBe(123.45);
      expect(parseDecimal('-123.45')).toBe(-123.45);
      expect(parseDecimal('123')).toBe(123);
    });

    it('handles invalid inputs gracefully', () => {
      expect(parseDecimal('abc')).toBeUndefined();
      expect(parseDecimal('')).toBeUndefined();
      expect(parseDecimal(null)).toBeUndefined();
      expect(parseDecimal(undefined)).toBeUndefined();
    });
  });

  describe('clampNumeric', () => {
    it('clamps to min', () => {
      expect(clampNumeric(5, { min: 10 })).toBe(10);
      expect(clampNumeric(15, { min: 10 })).toBe(15);
    });

    it('clamps to max', () => {
      expect(clampNumeric(20, { max: 10 })).toBe(10);
      expect(clampNumeric(5, { max: 10 })).toBe(5);
    });

    it('clamps to min and max', () => {
      expect(clampNumeric(5, { min: 10, max: 20 })).toBe(10);
      expect(clampNumeric(25, { min: 10, max: 20 })).toBe(20);
      expect(clampNumeric(15, { min: 10, max: 20 })).toBe(15);
    });
    
    it('handles undefined', () => {
      expect(clampNumeric(undefined, { min: 10 })).toBeUndefined();
    });
  });

  describe('isValidNumericInput', () => {
    it('allows valid inputs', () => {
      expect(isValidNumericInput('123')).toBe(true);
      expect(isValidNumericInput('123.45')).toBe(true);
      expect(isValidNumericInput('-123')).toBe(true);
      expect(isValidNumericInput('')).toBe(true);
      expect(isValidNumericInput('-')).toBe(true);
    });

    it('rejects invalid inputs', () => {
      expect(isValidNumericInput('123a')).toBe(false);
      expect(isValidNumericInput('1e5')).toBe(false); // scientific notation rejected
    });

    it('respects allowDecimal flag', () => {
      expect(isValidNumericInput('123.45', false)).toBe(false);
      expect(isValidNumericInput('123', false)).toBe(true);
    });
  });
});
