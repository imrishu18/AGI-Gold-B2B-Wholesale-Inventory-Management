import { describe, it, expect } from 'vitest';
import { SingleFlight } from '../lib/single-flight';

describe('SingleFlight', () => {
  it('should only execute the operation once for concurrent callers', async () => {
    const flight = new SingleFlight<string>();
    let executionCount = 0;

    const operation = async () => {
      executionCount++;
      return new Promise<string>((resolve) => {
        setTimeout(() => resolve('success'), 50);
      });
    };

    const promise1 = flight.do(operation);
    const promise2 = flight.do(operation);
    const promise3 = flight.do(operation);

    const results = await Promise.all([promise1, promise2, promise3]);

    expect(results).toEqual(['success', 'success', 'success']);
    expect(executionCount).toBe(1);
  });

  it('should allow subsequent calls after the first one resolves', async () => {
    const flight = new SingleFlight<string>();
    let executionCount = 0;

    const operation = async () => {
      executionCount++;
      return new Promise<string>((resolve) => {
        setTimeout(() => resolve('success'), 10);
      });
    };

    await flight.do(operation);
    expect(executionCount).toBe(1);

    await flight.do(operation);
    expect(executionCount).toBe(2);
  });

  it('should clear in-flight promise if the operation rejects', async () => {
    const flight = new SingleFlight<string>();
    let executionCount = 0;

    const operation = async () => {
      executionCount++;
      return new Promise<string>((_, reject) => {
        setTimeout(() => reject(new Error('failed')), 10);
      });
    };

    const promise1 = flight.do(operation);
    const promise2 = flight.do(operation);

    await expect(Promise.all([promise1, promise2])).rejects.toThrow('failed');
    expect(executionCount).toBe(1);

    // Subsequent call should trigger a new execution
    const promise3 = flight.do(async () => 'recovered');
    const result = await promise3;
    expect(result).toBe('recovered');
  });
});
