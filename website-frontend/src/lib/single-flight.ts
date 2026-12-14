/**
 * A utility to ensure that concurrent calls to an asynchronous operation
 * share the same in-flight Promise.
 *
 * This is particularly useful for token refresh logic in interceptors,
 * ensuring that multiple concurrent 401s don't trigger multiple refresh requests.
 */
export class SingleFlight<T> {
  private inFlightPromise: Promise<T> | null = null;

  /**
   * Executes the provided operation. If an operation is already in flight,
   * it returns the existing Promise instead of starting a new one.
   * The Promise is cleared from state once it resolves or rejects.
   *
   * @param operation The async operation to execute.
   * @returns A Promise that resolves with the result of the operation.
   */
  async do(operation: () => Promise<T>): Promise<T> {
    if (this.inFlightPromise) {
      return this.inFlightPromise;
    }

    this.inFlightPromise = operation();

    try {
      const result = await this.inFlightPromise;
      return result;
    } finally {
      this.inFlightPromise = null;
    }
  }
}
