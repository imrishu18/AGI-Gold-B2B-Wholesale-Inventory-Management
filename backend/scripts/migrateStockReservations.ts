import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

import { env } from "../src/config/env";
import { OrderModel } from "../src/models/Order.model";
import { ProductModel } from "../src/models/Product.model";
import { availableQuantityFor, reservationWindow, reserveStock } from "../src/services/stockReservation.service";
import { selectTestDatabase } from "../src/tests/helpers/databaseSafety";

const mode = process.argv.includes("--apply") ? "apply" : "dry-run";
const isApply = mode === "apply";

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
    const productsScanned = await ProductModel.countDocuments({});
    const missingReserved = await ProductModel.find({ reservedQuantity: { $exists: false } }).select("_id").lean();
    const legacyPending = await OrderModel.find({ orderStatus: "pending", $or: [{ reservation: { $exists: false } }, { "reservation.status": { $in: [null, "none"] } }] }).sort({ createdAt: 1, _id: 1 }).lean();
    const simulatedReserved = new Map<string, number>();
    const conflicts: Array<Record<string, unknown>> = [];
    const reservable: string[] = [];

    for (const order of legacyPending) {
      let orderConflict = false;
      for (const item of order.products) {
        const product = await ProductModel.findById(item.productId).select("quantity reservedQuantity name").lean();
        const alreadySimulated = simulatedReserved.get(String(item.productId)) ?? 0;
        const availableQuantity = availableQuantityFor(product ?? { quantity: 0, reservedQuantity: 0 }) - alreadySimulated;
        if (!product || availableQuantity < item.quantity) {
          orderConflict = true;
          conflicts.push({ orderId: order.orderId, productId: String(item.productId), requiredQuantity: item.quantity, availableQuantity: Math.max(0, availableQuantity) });
        }
      }
      if (!orderConflict) {
        reservable.push(order.orderId);
        for (const item of order.products) simulatedReserved.set(String(item.productId), (simulatedReserved.get(String(item.productId)) ?? 0) + item.quantity);
      }
    }

    console.info(JSON.stringify({ mode, productsScanned, productsInitialized: missingReserved.length, legacyPendingOrders: legacyPending.length, ordersReservable: reservable, ordersWithConflicts: conflicts }, null, 2));
    if (conflicts.length) { process.exitCode = 1; return; }
    if (!isApply) return;

    const initSession = await mongoose.startSession();
    try {
      await initSession.withTransaction(async () => {
        await ProductModel.updateMany({ reservedQuantity: { $exists: false } }, { $set: { reservedQuantity: 0 } }, { session: initSession });
      });
    } finally { await initSession.endSession(); }

    for (const order of legacyPending) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const fresh = await OrderModel.findOne({ _id: order._id, orderStatus: "pending", $or: [{ reservation: { $exists: false } }, { "reservation.status": { $in: [null, "none"] } }] }).session(session);
          if (!fresh) return;
          await reserveStock(fresh.products.map((item) => ({ productId: item.productId, quantity: item.quantity, productName: item.productName })), session);
          const window = reservationWindow();
          fresh.reservation = { status: "active", reservedAt: window.reservedAt, expiresAt: window.expiresAt, completedAt: null, reason: "migration" } as never;
          await fresh.save({ session });
        });
      } finally { await session.endSession(); }
    }
  } finally {
    await mongoose.disconnect();
    await database.replSet?.stop();
  }
};

run().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
