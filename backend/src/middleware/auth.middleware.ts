import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { Types } from "mongoose";

import { env } from "../config/env";
import type { CustomerCategory } from "../constants/customerCategory";
import { ROLE_VALUES, ROLES, type Role } from "../constants/roles";
import { AdminModel } from "../models/Admin.model";
import { CustomerModel } from "../models/Customer.model";
import { SalespersonModel } from "../models/Salesperson.model";
import type { AccessTokenPayload } from "../types/auth.types";
import { AppError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";

const isRole = (value: unknown): value is Role =>
  typeof value === "string" && ROLE_VALUES.includes(value as Role);

const activeSubject = async (
  userId: string,
  role: Role,
): Promise<{ customerCategory?: CustomerCategory } | null> => {
  if (!Types.ObjectId.isValid(userId)) return null;
  const query = { _id: userId, isActive: true };
  if (role === ROLES.ADMIN) return await AdminModel.exists(query) ? {} : null;
  if (role === ROLES.CUSTOMER) {
    const customer = await CustomerModel.findOne(query).select("category").lean();
    return customer ? { customerCategory: customer.category } : null;
  }
  return await SalespersonModel.exists(query) ? {} : null;
};

export const authenticate: RequestHandler = asyncHandler(async (req, _res, next) => {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    throw new AppError("Authentication required", 401);
  }
  if (!env.JWT_ACCESS_SECRET) {
    throw new AppError("Access token service is not configured", 503);
  }

  try {
    const payload = jwt.verify(
      authorization.slice(7),
      env.JWT_ACCESS_SECRET,
    ) as Partial<AccessTokenPayload>;

    if (typeof payload.sub !== "string" || !isRole(payload.role)) {
      throw new AppError("Invalid access token", 401);
    }
    const subject = await activeSubject(payload.sub, payload.role);
    if (!subject) {
      throw new AppError("User account is inactive", 403);
    }

    req.user = { id: payload.sub, role: payload.role, ...subject };
    next();
  } catch (error: unknown) {
    next(
      error instanceof AppError
        ? error
        : new AppError("Invalid or expired access token", 401),
    );
  }
});
