import mongoose from "mongoose";

beforeAll(async () => {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error("MONGO_URI not set for integration tests");
  await mongoose.connect(uri);
});

afterAll(async () => {
  await mongoose.disconnect();
  await new Promise<void>((resolve) => setTimeout(resolve, 1000));
});
