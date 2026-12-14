import { Router } from "express";

import {
  addCartItemController,
  clearCartController,
  getCartController,
  removeCartItemController,
  updateCartItemController,
} from "../controllers/cart.controller";
import { ROLES } from "../constants/roles";
import { authenticate } from "../middleware/auth.middleware";
import { authorize } from "../middleware/role.middleware";
import { ensureSalespersonActive } from "../middleware/salespersonStatus.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  addCartItemSchema,
  cartProductParamsSchema,
  updateCartItemSchema,
} from "../validators/cart.validator";

export const cartRouter = Router();

cartRouter.use(
  authenticate,
  authorize(ROLES.CUSTOMER, ROLES.SALESPERSON),
  ensureSalespersonActive,
);
cartRouter.get("/", getCartController);
cartRouter.post("/items", validate(addCartItemSchema), addCartItemController);
cartRouter.put(
  "/items/:productId",
  validate(updateCartItemSchema),
  updateCartItemController,
);
cartRouter.delete(
  "/items/:productId",
  validate(cartProductParamsSchema),
  removeCartItemController,
);
cartRouter.delete("/", clearCartController);
