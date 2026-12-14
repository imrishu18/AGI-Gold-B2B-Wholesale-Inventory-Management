import type { RequestHandler } from "express";

import { getHealth } from "../services/health.service";
import { successResponse } from "../utils/apiResponse";

export const healthController: RequestHandler = (_req, res) => {
  const health = getHealth();
  successResponse(res, "Backend health check successful", health);
};
