import type { RequestHandler } from "express";

import type { Role } from "../constants/roles";
import { AppError } from "../utils/appError";

export const authorize = (...allowedRoles: readonly Role[]): RequestHandler => {
  return (req, _res, next) => {
    if (!req.user) {
      next(new AppError("Authentication required", 401));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError("You are not authorized for this resource", 403));
      return;
    }
    next();
  };
};
