import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const optionalFutureSecret = z.string().default("");

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().positive().max(65535).default(5000),
    MONGO_URI: z.string().min(1, "MONGO_URI is required"),
    MONGO_TEST_URI: z.string().default(""),
    CLIENT_ADMIN_URL: z.url().default("http://localhost:5173"),
    JWT_ACCESS_SECRET: optionalFutureSecret,
    JWT_ACCESS_EXPIRES_IN: z.string().min(1).default("15m"),
    REFRESH_TOKEN_EXPIRES_DAYS: z.coerce.number().int().positive().max(365).default(30),
    PASSWORD_RESET_TOKEN_SECRET: optionalFutureSecret,
    PASSWORD_RESET_TOKEN_EXPIRES_IN: z.string().min(1).default("10m"),
    BCRYPT_SALT_ROUNDS: z.coerce.number().int().positive().default(10),
    CLOUDINARY_CLOUD_NAME: optionalFutureSecret,
    CLOUDINARY_API_KEY: optionalFutureSecret,
    CLOUDINARY_API_SECRET: optionalFutureSecret,
    RESEND_API_KEY: optionalFutureSecret,
    EMAIL_FROM: optionalFutureSecret,
    ADMIN_SEED_NAME: optionalFutureSecret,
    ADMIN_SEED_LOGIN_ID: optionalFutureSecret,
    ADMIN_SEED_EMAIL: optionalFutureSecret,
    ADMIN_SEED_PHONE: optionalFutureSecret,
    ADMIN_SEED_PASSWORD: optionalFutureSecret,
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
    STOCK_RESERVATION_HOURS: z.coerce.number().int().positive().default(48),
    STOCK_RESERVATION_SWEEP_INTERVAL_MS: z.coerce.number().int().positive().default(60000),
  })
  .superRefine((value, ctx) => {
    if (value.NODE_ENV !== "production") return;

    for (const key of ["JWT_ACCESS_SECRET", "PASSWORD_RESET_TOKEN_SECRET"] as const) {
      if (value[key].trim().length < 32) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `${key} must be at least 32 characters in production`,
        });
      }
    }
  });


const result = envSchema.safeParse(process.env);

if (!result.success) {
  const details = result.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid environment configuration: ${details}`);
}

export const env = Object.freeze(result.data);
export type Env = z.infer<typeof envSchema>;
