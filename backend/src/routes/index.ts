import { Router } from "express";

import { authRouter } from "./auth.routes";
import { bannerRouter } from "./banner.routes";
import { categoryRouter } from "./category.routes";
import { cartRouter } from "./cart.routes";
import { customerRouter } from "./customer.routes";
import { productRouter } from "./product.routes";
import { orderRouter } from "./order.routes";
import { notificationRouter } from "./notification.routes";
import { adminNotificationRouter } from "./adminNotification.routes";
import { salespersonRouter } from "./salesperson.routes";
import { uploadRouter } from "./upload.routes";

export const apiRouter = Router();

apiRouter.use("/auth", authRouter);
apiRouter.use("/banners", bannerRouter);
apiRouter.use("/categories", categoryRouter);
apiRouter.use("/cart", cartRouter);
apiRouter.use("/customers", customerRouter);
apiRouter.use("/products", productRouter);
apiRouter.use("/orders", orderRouter);
apiRouter.use("/notifications", notificationRouter);
apiRouter.use("/admin/notifications", adminNotificationRouter);
apiRouter.use("/salespersons", salespersonRouter);
apiRouter.use("/uploads", uploadRouter);
