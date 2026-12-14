import mongoose from "mongoose";

import { env } from "../src/config/env";
import { CategoryModel } from "../src/models/Category.model";

const APPLY_FLAG = "--apply";
const INDEX_NAME = "category_active_name_unique";

const run = async (): Promise<void> => {
  if (env.NODE_ENV === "production") {
    throw new Error("Refusing to migrate category indexes in production.");
  }

  await mongoose.connect(env.MONGO_URI);
  try {
    const duplicates = await CategoryModel.aggregate<{ _id: string; count: number }>([
      { $match: { isDeleted: false } },
      { $group: { _id: { $toLower: { $trim: { input: "$name" } } }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
      { $limit: 1 },
    ]);
    if (duplicates.length > 0) {
      throw new Error("Active duplicate category names must be resolved before migration.");
    }

    const indexes = await CategoryModel.collection.indexes();
    const hasLegacyIndex = indexes.some((index) => index.name === "name_1" && index.unique === true);
    const hasTargetIndex = indexes.some((index) => index.name === INDEX_NAME);

    if (!process.argv.includes(APPLY_FLAG)) {
      console.info(`Category index check passed; legacy index: ${hasLegacyIndex ? "present" : "absent"}; target index: ${hasTargetIndex ? "present" : "absent"}.`);
      console.info(`Run this script with ${APPLY_FLAG} to apply the non-production migration.`);
      return;
    }

    if (hasLegacyIndex) await CategoryModel.collection.dropIndex("name_1");
    if (!hasTargetIndex) {
      await CategoryModel.collection.createIndex(
        { name: 1 },
        {
          name: INDEX_NAME,
          unique: true,
          partialFilterExpression: { isDeleted: false },
          collation: { locale: "en", strength: 2 },
        },
      );
    }
    console.info("Category active-name index migration completed.");
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Category index migration failed.");
  process.exitCode = 1;
});
