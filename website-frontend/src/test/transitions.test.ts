import { describe, it, expect } from 'vitest';
import { getValidNextStatuses } from '../features/orders/transitions';

describe('getValidNextStatuses', () => {
  it('allows confirmed and cancelled from pending', () => {
    expect(getValidNextStatuses('pending')).toEqual(['confirmed', 'cancelled']);
  });

  it('allows shipped and cancelled from confirmed', () => {
    expect(getValidNextStatuses('confirmed')).toEqual(['shipped', 'cancelled']);
  });

  it('allows delivered from shipped', () => {
    expect(getValidNextStatuses('shipped')).toEqual(['delivered']);
  });

  it('allows no transitions from delivered or cancelled', () => {
    expect(getValidNextStatuses('delivered')).toEqual([]);
    expect(getValidNextStatuses('cancelled')).toEqual([]);
  });
});
