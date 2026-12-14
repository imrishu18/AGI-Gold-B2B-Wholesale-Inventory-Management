import {
  OrderSummary,
  OrderDetail,
  OrderListParams,
  OrderStatus,
  PaymentStatus,
  OrderReservation,
  UpdateOrderQuantitiesRequest,
  PaginatedResult,
} from './models';

function mapReservation(value: unknown): OrderReservation | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const record = value as Record<string, unknown>;
  const status = record.status;
  if (
    status !== 'none' &&
    status !== 'active' &&
    status !== 'consumed' &&
    status !== 'released' &&
    status !== 'expired'
  ) {
    return undefined;
  }
  return {
    status,
    reservedAt:
      typeof record.reservedAt === 'string'
        ? record.reservedAt
        : record.reservedAt
          ? String(record.reservedAt)
          : null,
    expiresAt:
      typeof record.expiresAt === 'string'
        ? record.expiresAt
        : record.expiresAt
          ? String(record.expiresAt)
          : null,
    completedAt:
      typeof record.completedAt === 'string'
        ? record.completedAt
        : record.completedAt
          ? String(record.completedAt)
          : null,
    reason: typeof record.reason === 'string' ? record.reason : null,
  };
}

export interface OrderGateway {
  listOrders(params: OrderListParams, signal?: AbortSignal): Promise<PaginatedResult<OrderSummary>>;
  getOrder(orderId: string, signal?: AbortSignal): Promise<OrderDetail>;
  updateOrderStatus(orderId: string, nextStatus: OrderStatus, adminNote?: string): Promise<void>;
  updatePaymentStatus(orderId: string, nextStatus: PaymentStatus): Promise<void>;
  updateOrderQuantities(orderId: string, request: UpdateOrderQuantitiesRequest): Promise<void>;
  uploadInvoice(orderId: string, file: File): Promise<void>;
}
import { apiGet, apiPut, apiUpload, extractPaginationMeta } from '../../api/helpers';

export class ApiOrderGateway implements OrderGateway {
  async listOrders(
    params: OrderListParams,
    signal?: AbortSignal
  ): Promise<PaginatedResult<OrderSummary>> {
    const queryParams = new URLSearchParams();
    queryParams.set('page', (params.page || 1).toString());
    queryParams.set('limit', (params.limit || 10).toString());
    if (params.search) queryParams.set('search', params.search);
    if (params.orderStatus) queryParams.set('orderStatus', params.orderStatus);
    if (params.paymentStatus) queryParams.set('paymentStatus', params.paymentStatus);
    if (params.placedBy) queryParams.set('placedBy', params.placedBy);

    const data = await apiGet<{
      orders: Record<string, unknown>[];
      meta?: { page: number; limit: number; total: number; totalPages: number };
    }>(`/orders?${queryParams.toString()}`, { signal });

    const mapOrderSummary = (o: Record<string, unknown>): OrderSummary => ({
      id: String(o.id),
      businessOrderId: String(o.orderId),
      customerName: String(o.customerName),
      productSummary: String(o.productSummary),
      totalQuantity: Number(o.totalQuantity),
      orderStatus: o.orderStatus as OrderStatus,
      paymentStatus: o.paymentStatus as PaymentStatus,
      invoiceStatus: o.invoice ? 'uploaded' : 'none',
      reservation: mapReservation(o.reservation),
      createdAt: String(o.createdAt),
    });

    const items = data.orders.map(mapOrderSummary);
    const meta = extractPaginationMeta(data.meta, items.length, params.limit);
    return {
      items,
      ...meta,
    };
  }

  async getOrder(orderId: string, signal?: AbortSignal): Promise<OrderDetail> {
    const data = await apiGet<{ order: OrderDetail & { _id?: string } }>(`/orders/${orderId}`, {
      signal,
    });

    // Map _id to id if necessary
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const mapOrder = (apiOrder: Record<string, any>): OrderDetail => {
      const { _id, orderId, products, ...rest } = apiOrder;
      return {
        ...rest,
        id: _id || apiOrder.id,
        businessOrderId: orderId || apiOrder.businessOrderId,
        subtotal: apiOrder.subtotal ?? apiOrder.totalAmount ?? 0,
        tax: apiOrder.tax ?? 0,
        discountTotal: apiOrder.discountTotal ?? 0,
        total: apiOrder.total ?? apiOrder.totalAmount ?? 0,
        invoiceUrl: apiOrder.invoice?.url || null,
        invoiceName: apiOrder.invoice?.originalName || null,
        invoiceSize: apiOrder.invoice?.size || null,
        adminNote: apiOrder.adminNote || null,
        createdAt: apiOrder.createdAt,
        updatedAt: apiOrder.updatedAt,
        reservation: mapReservation(apiOrder.reservation),
        items:
          products?.map((p: Record<string, unknown>) => ({
            productId: String(p.productId),
            name: p.productName,
            imageUrl:
              (p.productImage as Record<string, string>)?.url || p.productImage || undefined,
            unitPrice: p.price ?? 0,
            originalPrice: p.price ?? 0,
            quantity: p.quantity ?? 0,
            availableQuantity: p.availableQuantity,
            subtotal: p.subtotal ?? 0,
            sku: 'N/A',
          })) ||
          apiOrder.items ||
          [],
      } as OrderDetail;
    };

    return mapOrder(data.order as unknown as Record<string, unknown>);
  }

  async updateOrderStatus(
    orderId: string,
    nextStatus: OrderStatus,
    adminNote?: string
  ): Promise<void> {
    await apiPut(`/orders/${orderId}/status`, { orderStatus: nextStatus, adminNote });
  }

  async updatePaymentStatus(orderId: string, nextStatus: PaymentStatus): Promise<void> {
    await apiPut(`/orders/${orderId}/payment`, { paymentStatus: nextStatus });
  }

  async updateOrderQuantities(
    orderId: string,
    request: UpdateOrderQuantitiesRequest
  ): Promise<void> {
    await apiPut(`/orders/${orderId}/quantity`, { items: request.quantities });
  }

  async uploadInvoice(orderId: string, file: File): Promise<void> {
    const formData = new FormData();
    formData.append('file', file);
    await apiUpload(`/orders/${orderId}/invoice`, formData);
  }
}

export class MockOrderGateway implements OrderGateway {
  public orders: OrderDetail[] = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.orders = [
      {
        id: 'ord-1',
        businessOrderId: 'ORD-1001',
        customerName: 'Alice Smith',
        customerEmail: 'alice@example.com',
        customerPhone: '555-0101',
        orderStatus: 'pending',
        paymentStatus: 'pending',
        subtotal: 100,
        tax: 10,
        discountTotal: 0,
        total: 110,
        totalQuantity: 2,
        placedBy: 'customer',
        salespersonName: null,
        invoiceUrl: null,
        invoiceName: null,
        invoiceMimeType: null,
        invoiceSize: null,
        adminNote: null,
        reservation: {
          status: 'active',
          reservedAt: '2026-08-07T10:00:00.000Z',
          expiresAt: '2026-08-09T10:00:00.000Z',
          completedAt: null,
          reason: 'order_placed',
        },
        createdAt: new Date().toISOString(),
        items: [
          {
            productId: 'prod-1',
            imageUrl: undefined,
            name: 'Widget A',
            sku: 'WA-01',
            unitPrice: 50,
            originalPrice: 50,
            quantity: 2,
            availableQuantity: 70,
            subtotal: 100,
          },
        ],
      },
      {
        id: 'ord-2',
        businessOrderId: 'ORD-1002',
        customerName: 'Bob Jones',
        customerEmail: 'bob@example.com',
        customerPhone: '555-0202',
        orderStatus: 'confirmed',
        paymentStatus: 'paid',
        subtotal: 200,
        tax: 20,
        discountTotal: 0,
        total: 220,
        totalQuantity: 1,
        placedBy: 'customer',
        salespersonName: null,
        invoiceUrl: null,
        invoiceName: null,
        invoiceMimeType: null,
        invoiceSize: null,
        adminNote: null,
        reservation: {
          status: 'consumed',
          reservedAt: '2026-08-05T10:00:00.000Z',
          expiresAt: '2026-08-07T10:00:00.000Z',
          completedAt: '2026-08-06T10:00:00.000Z',
          reason: 'confirmed',
        },
        createdAt: new Date().toISOString(),
        items: [
          {
            productId: 'prod-2',
            imageUrl: undefined,
            name: 'Widget B',
            sku: 'WB-01',
            unitPrice: 200,
            originalPrice: 200,
            quantity: 1,
            availableQuantity: 14,
            subtotal: 200,
          },
        ],
      },
    ];
  }

  async listOrders(params: OrderListParams): Promise<PaginatedResult<OrderSummary>> {
    const { page = 1, limit = 10, search, orderStatus, paymentStatus, placedBy } = params;

    let filtered = this.orders;

    if (search) {
      const lower = search.toLowerCase();
      filtered = filtered.filter(
        (o) =>
          o.businessOrderId.toLowerCase().includes(lower) ||
          o.customerName.toLowerCase().includes(lower) ||
          o.customerPhone.includes(lower)
      );
    }

    if (orderStatus) {
      filtered = filtered.filter((o) => o.orderStatus === orderStatus);
    }

    if (paymentStatus) {
      filtered = filtered.filter((o) => o.paymentStatus === paymentStatus);
    }

    if (placedBy) {
      filtered = filtered.filter((o) => o.placedBy === placedBy);
    }

    const startIndex = (page - 1) * limit;
    const items = filtered.slice(startIndex, startIndex + limit).map((o) => {
      let summaryText: string;
      if (o.items.length === 0) {
        summaryText = 'Empty order';
      } else if (o.items.length === 1) {
        summaryText = o.items[0].name;
      } else {
        summaryText = `${o.items[0].name} + ${o.items.length - 1} more`;
      }

      const summary: OrderSummary = {
        id: o.id,
        businessOrderId: o.businessOrderId,
        customerName: o.customerName,
        productSummary: summaryText,
        totalQuantity: o.totalQuantity,
        orderStatus: o.orderStatus,
        paymentStatus: o.paymentStatus,
        invoiceStatus: o.invoiceUrl ? 'uploaded' : 'none',
        reservation: o.reservation,
        createdAt: o.createdAt,
      };
      return summary;
    });

    return {
      items,
      page,
      limit,
      total: filtered.length,
      totalPages: Math.ceil(filtered.length / limit) || 1,
      pageSize: limit,
      totalCount: filtered.length,
    };
  }

  async getOrder(orderId: string): Promise<OrderDetail> {
    const order = this.orders.find((o) => o.businessOrderId === orderId || o.id === orderId);
    if (!order) {
      const err = new Error('Not Found');
      (err as Error & { status?: number }).status = 404;
      throw err;
    }
    return JSON.parse(JSON.stringify(order));
  }

  async updateOrderStatus(
    orderId: string,
    nextStatus: OrderStatus,
    adminNote?: string
  ): Promise<void> {
    const order = this.orders.find((o) => o.businessOrderId === orderId || o.id === orderId);
    if (!order) throw new Error('Not found');
    if (order.orderStatus === 'pending' && nextStatus === 'confirmed') {
      order.reservation = {
        status: 'consumed',
        reservedAt: order.reservation?.reservedAt ?? null,
        expiresAt: order.reservation?.expiresAt ?? null,
        completedAt: new Date().toISOString(),
        reason: 'confirmed',
      };
    } else if (order.orderStatus === 'pending' && nextStatus === 'cancelled') {
      order.reservation = {
        status: 'released',
        reservedAt: order.reservation?.reservedAt ?? null,
        expiresAt: order.reservation?.expiresAt ?? null,
        completedAt: new Date().toISOString(),
        reason: 'pending_cancelled',
      };
    }
    order.orderStatus = nextStatus;
    if (adminNote) order.adminNote = adminNote;
  }

  async updatePaymentStatus(orderId: string, nextStatus: PaymentStatus): Promise<void> {
    const order = this.orders.find((o) => o.businessOrderId === orderId || o.id === orderId);
    if (!order) throw new Error('Not found');
    order.paymentStatus = nextStatus;
  }

  async updateOrderQuantities(
    orderId: string,
    request: UpdateOrderQuantitiesRequest
  ): Promise<void> {
    const order = this.orders.find((o) => o.businessOrderId === orderId || o.id === orderId);
    if (!order) throw new Error('Not found');

    if (order.orderStatus !== 'pending') {
      throw new Error('Only pending orders can have quantities modified');
    }

    for (const update of request.quantities) {
      const item = order.items.find((i) => i.productId === update.productId);
      if (item) {
        item.quantity = update.quantity;
        item.subtotal = item.quantity * item.unitPrice;
      }
    }

    order.totalQuantity = order.items.reduce((sum, item) => sum + item.quantity, 0);
    order.subtotal = order.items.reduce((sum, item) => sum + item.subtotal, 0);
    order.total = order.subtotal + order.tax - order.discountTotal;
  }

  async uploadInvoice(orderId: string, file: File): Promise<void> {
    const order = this.orders.find((o) => o.businessOrderId === orderId || o.id === orderId);
    if (!order) throw new Error('Not found');

    order.invoiceName = file.name;
    order.invoiceMimeType = file.type;
    order.invoiceSize = file.size;
    order.invoiceUrl = URL.createObjectURL(file);
  }
}
export const orderGateway: OrderGateway = new ApiOrderGateway();
