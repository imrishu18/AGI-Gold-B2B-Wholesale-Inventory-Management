import { envSchema } from "../../config/env";

describe("Environment Validation", () => {
  const getBaseEnv = () => ({
    MONGO_URI: "mongodb://localhost:27017/test",
  });

  describe("REFRESH_TOKEN_EXPIRES_DAYS", () => {
    it("accepts valid intended values", () => {
      const result = envSchema.safeParse({ ...getBaseEnv(), REFRESH_TOKEN_EXPIRES_DAYS: "90" });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.REFRESH_TOKEN_EXPIRES_DAYS).toBe(90);
      }
    });

    it("accepts valid intended values (maximum 365)", () => {
      const result = envSchema.safeParse({ ...getBaseEnv(), REFRESH_TOKEN_EXPIRES_DAYS: "365" });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.REFRESH_TOKEN_EXPIRES_DAYS).toBe(365);
      }
    });

    it("rejects zero", () => {
      const result = envSchema.safeParse({ ...getBaseEnv(), REFRESH_TOKEN_EXPIRES_DAYS: "0" });
      expect(result.success).toBe(false);
    });

    it("rejects negative values", () => {
      const result = envSchema.safeParse({ ...getBaseEnv(), REFRESH_TOKEN_EXPIRES_DAYS: "-1" });
      expect(result.success).toBe(false);
    });

    it("rejects non-integer values", () => {
      const result = envSchema.safeParse({ ...getBaseEnv(), REFRESH_TOKEN_EXPIRES_DAYS: "1.5" });
      expect(result.success).toBe(false);
    });

    it("rejects values exceeding the documented maximum", () => {
      const result = envSchema.safeParse({ ...getBaseEnv(), REFRESH_TOKEN_EXPIRES_DAYS: "366" });
      expect(result.success).toBe(false);
    });
  });

  describe("production secrets", () => {
    it("requires strong JWT and password-reset secrets in production", () => {
      const result = envSchema.safeParse({
        ...getBaseEnv(),
        NODE_ENV: "production",
        JWT_ACCESS_SECRET: "",
        PASSWORD_RESET_TOKEN_SECRET: "short",
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.map((issue) => issue.path.join("."))).toEqual(
          expect.arrayContaining(["JWT_ACCESS_SECRET", "PASSWORD_RESET_TOKEN_SECRET"]),
        );
      }
    });

    it("accepts production when required token secrets are configured", () => {
      const result = envSchema.safeParse({
        ...getBaseEnv(),
        NODE_ENV: "production",
        JWT_ACCESS_SECRET: "a".repeat(32),
        PASSWORD_RESET_TOKEN_SECRET: "b".repeat(32),
      });

      expect(result.success).toBe(true);
    });
  });
});
