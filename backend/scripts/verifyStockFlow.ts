import { OrderModel } from "../src/models/Order.model";
import { ProductModel } from "../src/models/Product.model";
import { connectVerificationDatabase, disconnectVerificationDatabase, requireTestMarker } from "./databaseVerification";

const run = async (): Promise<void> => {
  const marker = requireTestMarker(process.env.TEST_VERIFY_MARKER, "TEST_VERIFY_MARKER");
  await connectVerificationDatabase();
  try {
    const order = await OrderModel.findOne({ customerName: marker }).lean();
    if (!order) throw new Error("TEST_AUTO_ order was not found.");
    for (const item of order.products) {
      const product = await ProductModel.findById(item.productId).select("quantity").lean();
      if (!product || product.quantity < 0) throw new Error("Stock verification failed for an order product.");
    }
    if (order.orderStatus === "cancelled" && order.stockReduced) throw new Error("Cancelled order still reports reduced stock.");
    console.info(`Stock DB verification passed for ${order.products.length} product(s).`);
  } finally { await disconnectVerificationDatabase(); }
};

run().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Stock verification failed."); process.exitCode = 1; });
