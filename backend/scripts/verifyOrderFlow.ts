import { NotificationModel } from "../src/models/Notification.model";
import { OrderModel } from "../src/models/Order.model";
import { connectVerificationDatabase, disconnectVerificationDatabase, requireTestMarker } from "./databaseVerification";

const run = async (): Promise<void> => {
  const marker = requireTestMarker(process.env.TEST_VERIFY_MARKER, "TEST_VERIFY_MARKER");
  await connectVerificationDatabase();
  try {
    const order = await OrderModel.findOne({ $or: [{ customerName: marker }, { customerEmail: { $regex: marker, $options: "i" } }] }).lean();
    if (!order) throw new Error("TEST_AUTO_ order was not found.");
    const notifications = await NotificationModel.countDocuments({ orderId: order._id });
    console.info(`Order DB verification passed; status: ${order.orderStatus}; notifications: ${notifications}.`);
  } finally { await disconnectVerificationDatabase(); }
};

run().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Order verification failed."); process.exitCode = 1; });
