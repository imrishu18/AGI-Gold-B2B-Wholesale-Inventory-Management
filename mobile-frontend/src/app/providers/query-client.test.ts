import { createAppQueryClient, shouldRetryQuery } from "./query-client";

describe("query retry policy", () => {
  it("does not retry authorization or validation failures", () => {
    expect(shouldRetryQuery(0, { response: { status: 401 } })).toBe(false);
    expect(shouldRetryQuery(0, { response: { status: 400 } })).toBe(false);
    expect(shouldRetryQuery(0, { response: { status: 422 } })).toBe(false);
  });

  it("allows limited safe query retries and no mutation retries", () => {
    const client = createAppQueryClient();

    expect(shouldRetryQuery(0, { response: { status: 503 } })).toBe(true);
    expect(shouldRetryQuery(2, { response: { status: 503 } })).toBe(false);
    expect(client.getDefaultOptions().mutations?.retry).toBe(false);
  });
});