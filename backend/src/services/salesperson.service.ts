import type { QueryFilter } from "mongoose";

import { ROLES } from "../constants/roles";
import {
  SALESPERSON_STATUSES,
  type SalespersonStatus,
} from "../constants/salespersonStatus";
import { OrderModel } from "../models/Order.model";
import {
  SalespersonModel,
  type Salesperson,
} from "../models/Salesperson.model";
import { AppError } from "../utils/appError";
import {
  createPaginationMeta,
  type PaginationMeta,
} from "../utils/pagination";
import { revokeAllUserRefreshTokens } from "./token.service";

export interface SalespersonListQuery {
  page: number;
  limit: number;
  search?: string;
  status?: SalespersonStatus;
}

export interface OrderIdsQuery {
  page: number;
  limit: number;
}

const safeSalesperson = (
  salesperson: Record<string, unknown>,
  orderCount = 0,
  latestOrderIds: string[] = [],
): Record<string, unknown> => ({
  id: String(salesperson._id),
  name: salesperson.name,
  phone: salesperson.phone,
  email: salesperson.email,
  status: salesperson.status,
  role: salesperson.role,
  isActive: salesperson.isActive,
  approvedAt: salesperson.approvedAt,
  approvedBy: salesperson.approvedBy,
  orderCount,
  latestOrderIds,
  createdAt: salesperson.createdAt,
  updatedAt: salesperson.updatedAt,
});

const getSalespersonDocument = async (salespersonId: string) => {
  const salesperson = await SalespersonModel.findById(salespersonId);
  if (!salesperson) throw new AppError("Salesperson not found", 404);
  return salesperson;
};

export const listSalespersons = async (query: SalespersonListQuery) => {
  const page = Number(query.page);
  const limit = Number(query.limit);
  const filter: QueryFilter<Salesperson> = {};
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = ["name", "phone", "email"].map((field) => ({
      [field]: { $regex: escaped, $options: "i" },
    }));
  }
  if (query.status) filter.status = query.status;

  const [salespersons, total] = await Promise.all([
    SalespersonModel.find(filter)
      .select(
        "name phone email status role isActive approvedAt approvedBy createdAt updatedAt",
      )
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    SalespersonModel.countDocuments(filter),
  ]);

  const safe = await Promise.all(
    salespersons.map(async (salesperson) => {
      const [orderCount, latestOrders] = await Promise.all([
        OrderModel.countDocuments({ salespersonId: salesperson._id }),
        OrderModel.find({ salespersonId: salesperson._id })
          .select("orderId")
          .sort({ createdAt: -1, _id: -1 })
          .limit(5)
          .lean(),
      ]);
      return safeSalesperson(
        salesperson as unknown as Record<string, unknown>,
        orderCount,
        latestOrders.map((order) => order.orderId),
      );
    }),
  );

  return {
    salespersons: safe,
    meta: createPaginationMeta(page, limit, total),
  };
};

export const approveSalesperson = async (
  salespersonId: string,
  adminId: string,
): Promise<Record<string, unknown>> => {
  const salesperson = await getSalespersonDocument(salespersonId);
  salesperson.status = SALESPERSON_STATUSES.ACTIVE;
  salesperson.isActive = true;
  salesperson.approvedAt = new Date();
  salesperson.approvedBy = adminId;
  await salesperson.save();
  const orderCount = await OrderModel.countDocuments({ salespersonId });
  return safeSalesperson(
    salesperson.toObject() as unknown as Record<string, unknown>,
    orderCount,
  );
};

export const blockSalesperson = async (
  salespersonId: string,
): Promise<Record<string, unknown>> => {
  const salesperson = await getSalespersonDocument(salespersonId);
  if (salesperson.status !== SALESPERSON_STATUSES.ACTIVE) {
    throw new AppError("Salesperson is not currently active", 409);
  }
  salesperson.status = SALESPERSON_STATUSES.BLOCKED;
  salesperson.isActive = false;
  await salesperson.save();
  await revokeAllUserRefreshTokens(salesperson.id, ROLES.SALESPERSON);
  const orderCount = await OrderModel.countDocuments({ salespersonId });
  return safeSalesperson(
    salesperson.toObject() as unknown as Record<string, unknown>,
    orderCount,
  );
};

export const unblockSalesperson = async (
  salespersonId: string,
): Promise<Record<string, unknown>> => {
  const salesperson = await getSalespersonDocument(salespersonId);
  if (salesperson.status !== SALESPERSON_STATUSES.BLOCKED) {
    throw new AppError("Salesperson is not currently blocked", 409);
  }
  salesperson.status = SALESPERSON_STATUSES.ACTIVE;
  salesperson.isActive = true;
  await salesperson.save();
  const orderCount = await OrderModel.countDocuments({ salespersonId });
  return safeSalesperson(
    salesperson.toObject() as unknown as Record<string, unknown>,
    orderCount,
  );
};

export const getSalespersonOrderIds = async (
  salespersonId: string,
  query: OrderIdsQuery,
) => {
  const salesperson = await getSalespersonDocument(salespersonId);
  const page = Number(query.page);
  const limit = Number(query.limit);
  const filter = { salespersonId: salesperson._id };
  const [orders, total] = await Promise.all([
    OrderModel.find(filter)
      .select("orderId createdAt")
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    OrderModel.countDocuments(filter),
  ]);
  return {
    salesperson: {
      id: salesperson.id,
      name: salesperson.name,
      email: salesperson.email,
      phone: salesperson.phone,
    },
    orderIds: orders.map((order) => order.orderId),
    totalOrders: total,
    meta: createPaginationMeta(page, limit, total),
  };
};

export const getSalespersonOrder = async (
  salespersonId: string,
  orderId: string,
): Promise<Record<string, unknown>> => {
  await getSalespersonDocument(salespersonId);
  const order = await OrderModel.findOne({ salespersonId, orderId })
    .select("-__v")
    .lean();
  if (!order) throw new AppError("Salesperson order not found", 404);
  return order as unknown as Record<string, unknown>;
};
