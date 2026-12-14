import { Router } from "express";

import {
  uploadMultipleController,
  uploadSingleController,
} from "../controllers/upload.controller";
import { ROLES } from "../constants/roles";
import { authenticate } from "../middleware/auth.middleware";
import { authorize } from "../middleware/role.middleware";
import {
  uploadMultipleProducts,
  uploadSingle,
} from "../middleware/upload.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  multipleUploadParamsSchema,
  singleUploadParamsSchema,
} from "../validators/upload.validator";

export const uploadRouter = Router();

uploadRouter.use(authenticate, authorize(ROLES.ADMIN));
uploadRouter.post(
  "/single/:target",
  validate(singleUploadParamsSchema),
  uploadSingle,
  uploadSingleController,
);
uploadRouter.post(
  "/multiple/:target",
  validate(multipleUploadParamsSchema),
  uploadMultipleProducts,
  uploadMultipleController,
);
