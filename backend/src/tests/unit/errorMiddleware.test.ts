import { normalizeError } from "../../middleware/error.middleware";

describe("error normalization", () => {
  it("maps malformed JSON parser errors to a controlled bad request", () => {
    const error = Object.assign(new SyntaxError("Unexpected token } in JSON"), {
      status: 400,
      type: "entity.parse.failed",
      body: "{bad",
    });

    expect(normalizeError(error)).toEqual({
      statusCode: 400,
      message: "Malformed JSON request body",
      errors: [],
      isOperational: true,
    });
  });

  it("maps MongoDB duplicate-key races to a safe conflict response", () => {
    expect(normalizeError({ code: 11000, keyValue: { email: "hidden" } })).toEqual({
      statusCode: 409,
      message: "Resource already exists",
      errors: [],
      isOperational: true,
    });
  });
});