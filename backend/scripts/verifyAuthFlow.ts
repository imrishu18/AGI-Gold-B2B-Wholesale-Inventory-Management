import { CustomerModel } from "../src/models/Customer.model";
import { RefreshTokenModel } from "../src/models/RefreshToken.model";
import { SalespersonModel } from "../src/models/Salesperson.model";
import { connectVerificationDatabase, disconnectVerificationDatabase, requireTestMarker } from "./databaseVerification";

const run = async (): Promise<void> => {
  const email = requireTestMarker(process.env.TEST_VERIFY_EMAIL, "TEST_VERIFY_EMAIL").toLowerCase();
  await connectVerificationDatabase();
  try {
    const user = await CustomerModel.findOne({ email }).lean() ?? await SalespersonModel.findOne({ email }).lean();
    if (!user) throw new Error("TEST_AUTO_ auth user was not found.");
    const tokenCount = await RefreshTokenModel.countDocuments({ userId: user._id });
    console.info(`Auth DB verification passed; refresh-token records: ${tokenCount}.`);
  } finally { await disconnectVerificationDatabase(); }
};

run().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Auth verification failed."); process.exitCode = 1; });
