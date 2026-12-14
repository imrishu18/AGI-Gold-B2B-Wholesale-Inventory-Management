import { Router } from "express";

import {
  createProductController,
  deleteProductController,
  getProductController,
  listProductsController,
  updateProductController,
} from "../controllers/product.controller";
import { ROLES } from "../constants/roles";
import { authenticate } from "../middleware/auth.middleware";
import { authorize } from "../middleware/role.middleware";
import { ensureSalespersonActive } from "../middleware/salespersonStatus.middleware";
import { uploadMultipleFor } from "../middleware/upload.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  createProductSchema,
  productIdParamsSchema,
  productQuerySchema,
  updateProductSchema,
} from "../validators/product.validator";

export const productRouter = Router();

productRouter.use(authenticate);
productRouter.get(
  "/",
  authorize(ROLES.ADMIN, ROLES.CUSTOMER, ROLES.SALESPERSON),
  ensureSalespersonActive,
  validate(productQuerySchema),
  listProductsController,
);
productRouter.get(
  "/:productId",
  authorize(ROLES.ADMIN, ROLES.CUSTOMER, ROLES.SALESPERSON),
  ensureSalespersonActive,
  validate(productIdParamsSchema),
  getProductController,
);
productRouter.post(
  "/",
  authorize(ROLES.ADMIN),
  uploadMultipleFor("product", 4),
  validate(createProductSchema),
  createProductController,
);
productRouter.put(
  "/:productId",
  authorize(ROLES.ADMIN),
  validate(productIdParamsSchema),
  uploadMultipleFor("product", 4),
  validate(updateProductSchema),
  updateProductController,
);
productRouter.delete(
  "/:productId",
  authorize(ROLES.ADMIN),
  validate(productIdParamsSchema),
  deleteProductController,
);
