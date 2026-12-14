import { Router } from "express";

import {
  getCustomerController,
  getMyProfileController,
  listCustomersController,
  searchCustomersController,
  updateCustomerCategoryController,
  updateMyProfileController,
} from "../controllers/customer.controller";
import { ROLES } from "../constants/roles";
import { authenticate } from "../middleware/auth.middleware";
import { authorize } from "../middleware/role.middleware";
import { ensureSalespersonActive } from "../middleware/salespersonStatus.middleware";
import { uploadCustomerProfile } from "../middleware/upload.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  customerCategorySchema,
  customerIdParamsSchema,
  customerListQuerySchema,
  customerSearchQuerySchema,
  updateMyProfileSchema,
} from "../validators/customer.validator";

export const customerRouter = Router();

customerRouter.use(authenticate);
customerRouter.get(
  "/",
  authorize(ROLES.ADMIN),
  validate(customerListQuerySchema),
  listCustomersController,
);
customerRouter.get(
  "/search",
  authorize(ROLES.ADMIN, ROLES.SALESPERSON),
  ensureSalespersonActive,
  validate(customerSearchQuerySchema),
  searchCustomersController,
);
customerRouter.get(
  "/me",
  authorize(ROLES.CUSTOMER),
  getMyProfileController,
);
customerRouter.put(
  "/me",
  authorize(ROLES.CUSTOMER),
  uploadCustomerProfile,
  validate(updateMyProfileSchema),
  updateMyProfileController,
);
customerRouter.get(
  "/:customerId",
  authorize(ROLES.ADMIN),
  validate(customerIdParamsSchema),
  getCustomerController,
);
customerRouter.put(
  "/:customerId/category",
  authorize(ROLES.ADMIN),
  validate(customerIdParamsSchema),
  validate(customerCategorySchema),
  updateCustomerCategoryController,
);
