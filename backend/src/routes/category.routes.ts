import { Router } from "express";

import {
  createCategoryController,
  deleteCategoryController,
  getCategoriesController,
  updateCategoryController,
} from "../controllers/category.controller";
import { ROLES } from "../constants/roles";
import { authenticate } from "../middleware/auth.middleware";
import { authorize } from "../middleware/role.middleware";
import { ensureSalespersonActive } from "../middleware/salespersonStatus.middleware";
import { uploadSingleFor } from "../middleware/upload.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  categoryIdParamsSchema,
  createCategorySchema,
  updateCategorySchema,
} from "../validators/category.validator";

export const categoryRouter = Router();

categoryRouter.use(authenticate);
categoryRouter.get(
  "/",
  authorize(ROLES.ADMIN, ROLES.CUSTOMER, ROLES.SALESPERSON),
  ensureSalespersonActive,
  getCategoriesController,
);
categoryRouter.post(
  "/",
  authorize(ROLES.ADMIN),
  uploadSingleFor("category"),
  validate(createCategorySchema),
  createCategoryController,
);
categoryRouter.put(
  "/:categoryId",
  authorize(ROLES.ADMIN),
  validate(categoryIdParamsSchema),
  uploadSingleFor("category"),
  validate(updateCategorySchema),
  updateCategoryController,
);
categoryRouter.delete(
  "/:categoryId",
  authorize(ROLES.ADMIN),
  validate(categoryIdParamsSchema),
  deleteCategoryController,
);
