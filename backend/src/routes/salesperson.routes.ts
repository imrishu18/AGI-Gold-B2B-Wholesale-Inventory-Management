import { Router } from "express";

import {
  approveSalespersonController,
  blockSalespersonController,
  unblockSalespersonController,
  listSalespersonsController,
  salespersonOrderController,
  salespersonOrderIdsController,
} from "../controllers/salesperson.controller";
import { ROLES } from "../constants/roles";
import { authenticate } from "../middleware/auth.middleware";
import { authorize } from "../middleware/role.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  salespersonIdParamsSchema,
  salespersonListQuerySchema,
  salespersonOrderDetailSchema,
  salespersonOrderIdsSchema,
} from "../validators/salesperson.validator";

export const salespersonRouter = Router();

salespersonRouter.use(authenticate, authorize(ROLES.ADMIN));
salespersonRouter.get(
  "/",
  validate(salespersonListQuerySchema),
  listSalespersonsController,
);
salespersonRouter.put(
  "/:salespersonId/approve",
  validate(salespersonIdParamsSchema),
  approveSalespersonController,
);
salespersonRouter.put(
  "/:salespersonId/block",
  validate(salespersonIdParamsSchema),
  blockSalespersonController,
);
salespersonRouter.put(
  "/:salespersonId/unblock",
  validate(salespersonIdParamsSchema),
  unblockSalespersonController,
);
salespersonRouter.get(
  "/:salespersonId/order-ids",
  validate(salespersonOrderIdsSchema),
  salespersonOrderIdsController,
);
salespersonRouter.get(
  "/:salespersonId/orders/:orderId",
  validate(salespersonOrderDetailSchema),
  salespersonOrderController,
);
