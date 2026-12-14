import { Router } from "express";

import {
  createBannerController,
  deleteBannerController,
  getBannersController,
  replaceBannerController,
} from "../controllers/banner.controller";
import { ROLES } from "../constants/roles";
import { authenticate } from "../middleware/auth.middleware";
import { authorize } from "../middleware/role.middleware";
import { ensureSalespersonActive } from "../middleware/salespersonStatus.middleware";
import { uploadSingleFor } from "../middleware/upload.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  bannerBodySchema,
  bannerIdParamsSchema,
} from "../validators/banner.validator";

export const bannerRouter = Router();

bannerRouter.use(authenticate);
bannerRouter.get(
  "/",
  authorize(ROLES.ADMIN, ROLES.CUSTOMER, ROLES.SALESPERSON),
  ensureSalespersonActive,
  getBannersController,
);
bannerRouter.post(
  "/",
  authorize(ROLES.ADMIN),
  uploadSingleFor("banner"),
  validate(bannerBodySchema),
  createBannerController,
);
bannerRouter.put(
  "/:bannerId",
  authorize(ROLES.ADMIN),
  validate(bannerIdParamsSchema),
  uploadSingleFor("banner"),
  validate(bannerBodySchema),
  replaceBannerController,
);
bannerRouter.delete(
  "/:bannerId",
  authorize(ROLES.ADMIN),
  validate(bannerIdParamsSchema),
  deleteBannerController,
);
