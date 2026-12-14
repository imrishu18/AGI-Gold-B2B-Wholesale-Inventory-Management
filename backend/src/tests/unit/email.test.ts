const { buildPasswordResetEmailFailureDiagnostic } = jest.requireActual("../../services/email.service") as typeof import("../../services/email.service");

describe("email service diagnostics", () => {
  it("redacts password-reset recipient and provider message from failure logs", () => {
    const diagnostic = buildPasswordResetEmailFailureDiagnostic({
      name: "provider_error",
      message: "failed for customer@example.test with code 123456",
      statusCode: 502,
    });

    expect(diagnostic).toEqual({
      provider: "resend",
      name: "provider_error",
      statusCode: 502,
    });
    expect(JSON.stringify(diagnostic)).not.toContain("customer@example.test");
    expect(JSON.stringify(diagnostic)).not.toContain("123456");
  });
});
