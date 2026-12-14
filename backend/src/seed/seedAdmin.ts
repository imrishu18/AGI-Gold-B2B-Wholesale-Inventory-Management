import { connectDB, disconnectDB } from "../config/db";
import { env } from "../config/env";
import { AdminModel } from "../models/Admin.model";
import { hashPassword } from "../utils/hash";

const seedAdmin = async (): Promise<void> => {
  const { ADMIN_SEED_NAME, ADMIN_SEED_LOGIN_ID, ADMIN_SEED_PASSWORD } = env;
  if (!ADMIN_SEED_NAME || !ADMIN_SEED_LOGIN_ID || !ADMIN_SEED_PASSWORD) {
    throw new Error(
      "ADMIN_SEED_NAME, ADMIN_SEED_LOGIN_ID, and ADMIN_SEED_PASSWORD are required",
    );
  }

  await connectDB();
  const identifiers: Record<string, string>[] = [
    { loginId: ADMIN_SEED_LOGIN_ID },
  ];
  if (env.ADMIN_SEED_EMAIL) {
    identifiers.push({ email: env.ADMIN_SEED_EMAIL.toLowerCase() });
  }
  if (env.ADMIN_SEED_PHONE) {
    identifiers.push({ phone: env.ADMIN_SEED_PHONE });
  }

  const existingAdmin = await AdminModel.exists({ $or: identifiers });
  if (existingAdmin) {
    console.info("Admin seed skipped: matching admin already exists");
    return;
  }

  await AdminModel.create({
    name: ADMIN_SEED_NAME,
    loginId: ADMIN_SEED_LOGIN_ID,
    email: env.ADMIN_SEED_EMAIL
      ? env.ADMIN_SEED_EMAIL.toLowerCase()
      : undefined,
    phone: env.ADMIN_SEED_PHONE || undefined,
    password: await hashPassword(ADMIN_SEED_PASSWORD),
  });
  console.info("Admin seeded successfully");
};

void seedAdmin()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Admin seed failed");
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDB();
  });
