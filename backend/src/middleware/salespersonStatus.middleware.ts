import type { RequestHandler } from "express";

import { ROLES } from "../constants/roles";
import { SALESPERSON_STATUSES } from "../constants/salespersonStatus";
import { SalespersonModel } from "../models/Salesperson.model";
import { AppError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";

export const ensureSalespersonActive: RequestHandler = asyncHandler(
  async (req, _res, next) => {
    if (!req.user) {
      throw new AppError("Authentication required", 401);
    }
    if (req.user.role !== ROLES.SALESPERSON) {
      next();
      return;
    }

    const salesperson = await SalespersonModel.findById(req.user.id)
      .select("status isActive")
      .lean();

    if (!salesperson || !salesperson.isActive) {
      throw new AppError("Salesperson account is inactive", 403);
    }
    if (salesperson.status === SALESPERSON_STATUSES.PENDING) {
      throw new AppError("Salesperson account is pending approval", 403);
    }
    if (salesperson.status === SALESPERSON_STATUSES.BLOCKED) {
      throw new AppError("Salesperson account is blocked", 403);
    }

    next();
  },
);
