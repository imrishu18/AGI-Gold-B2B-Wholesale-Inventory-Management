import { AppError } from "../../utils/appError";
import { withProviderTimeout } from "../../utils/providerTimeout";

describe("provider timeout helper", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("returns provider results that finish before the timeout", async () => {
    await expect(withProviderTimeout(Promise.resolve("sent"), 10_000, "Provider timed out"))
      .resolves.toBe("sent");
  });

  it("rejects hung provider operations with a controlled timeout error", async () => {
    const result = withProviderTimeout(new Promise<string>(() => undefined), 10_000, "Provider timed out");

    jest.advanceTimersByTime(10_000);

    await expect(result).rejects.toMatchObject({
      message: "Provider timed out",
      statusCode: 504,
    } satisfies Partial<AppError>);
  });
});
