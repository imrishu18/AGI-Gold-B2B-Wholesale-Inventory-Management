import type { RequestHandler } from "express";

import {
  approveSalesperson,
  blockSalesperson,
  unblockSalesperson,
  getSalespersonOrder,
  getSalespersonOrderIds,
  listSalespersons,
  type OrderIdsQuery,
  type SalespersonListQuery,
} from "../services/salesperson.service";
import { successResponse } from "../utils/apiResponse";
import { AppError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";

export const listSalespersonsController: RequestHandler = asyncHandler(
  async (req, res) => {
    const result = await listSalespersons(
      req.query as unknown as SalespersonListQuery,
    );
    return successResponse(
      res,
      "Salespersons retrieved successfully",
      { salespersons: result.salespersons },
      200,
      result.meta,
    );
  },
);

export const approveSalespersonController: RequestHandler = asyncHandler(
  async (req, res) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const salesperson = await approveSalesperson(
      req.params.salespersonId as string,
      req.user.id,
    );
    return successResponse(res, "Salesperson approved successfully", {
      salesperson,
    });
  },
);

export const blockSalespersonController: RequestHandler = asyncHandler(
  async (req, res) => {
    const salesperson = await blockSalesperson(
      req.params.salespersonId as string,
    );
    return successResponse(res, "Salesperson blocked successfully", {
      salesperson,
    });
  },
);

export const unblockSalespersonController: RequestHandler = asyncHandler(
  async (req, res) => {
    const salesperson = await unblockSalesperson(
      req.params.salespersonId as string,
    );
    return successResponse(res, "Salesperson unblocked successfully", {
      salesperson,
    });
  },
);

export const salespersonOrderIdsController: RequestHandler = asyncHandler(
  async (req, res) => {
    const result = await getSalespersonOrderIds(
      req.params.salespersonId as string,
      req.query as unknown as OrderIdsQuery,
    );
    return successResponse(
      res,
      "Salesperson order IDs retrieved successfully",
      {
        salesperson: result.salesperson,
        orderIds: result.orderIds,
        totalOrders: result.totalOrders,
      },
      200,
      result.meta,
    );
  },
);

export const salespersonOrderController: RequestHandler = asyncHandler(
  async (req, res) => {
    const order = await getSalespersonOrder(
      req.params.salespersonId as string,
      req.params.orderId as string,
    );
    return successResponse(res, "Salesperson order retrieved successfully", {
      order,
    });
  },
);
