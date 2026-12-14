import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

import { env } from "../src/config/env";
import { OrderModel } from "../src/models/Order.model";
import { ProductModel } from "../src/models/Product.model";
import { availableQuantityFor } from "../src/services/stockReservation.service";
import { selectTestDatabase } from "../src/tests/helpers/databaseSafety";

const resolveMigrationDatabase = async (): Promise<{ uri: string; replSet?: MongoMemoryReplSet }> => {
  if (process.argv.includes("--allow-production")) return { uri: env.MONGO_URI };
  try {
    return { uri: selectTestDatabase({ ...process.env, MONGO_URI: process.env.MONGO_TEST_URI || process.env.MONGO_URI }).uri };
  } catch {
    const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    return { uri: replSet.getUri("hardware_wholesale_test"), replSet };
  }
};

const run = async (): Promise<void> => {
  const database = await resolveMigrationDatabase();
  await mongoose.connect(database.uri);
  try {
    const activeOrders = await OrderModel.find({ orderStatus: "pending", "reservation.status": "active" }).lean();
    const expected = new Map<string, number>();
    for (const order of activeOrders) {
      for (const item of order.products) expected.set(String(item.productId), (expected.get(String(item.productId)) ?? 0) + item.quantity);
    }
    const products = await ProductModel.find({}).select("quantity reservedQuantity").lean();
    const violations: Array<Record<string, unknown>> = [];
    for (const product of products) {
      const reservedQuantity = product.reservedQuantity ?? 0;
      const expectedReserved = expected.get(String(product._id)) ?? 0;
      const availableQuantity = availableQuantityFor(product);
      if (reservedQuantity !== expectedReserved || product.quantity < 0 || reservedQuantity < 0 || reservedQuantity > product.quantity || availableQuantity !== product.quantity - reservedQuantity) {
        violations.push({ productId: String(product._id), quantity: product.quantity, reservedQuantity, expectedReserved, availableQuantity });
      }
    }
    console.info(JSON.stringify({ productsScanned: products.length, activePendingReservations: activeOrders.length, invariantViolations: violations }, null, 2));
    if (violations.length) process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    await database.replSet?.stop();
  }
};

run().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
