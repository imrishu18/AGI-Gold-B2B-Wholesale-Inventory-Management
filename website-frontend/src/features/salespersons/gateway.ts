import { OrderDetail } from '../orders/models';
import { MockOrderGateway } from '../orders/gateway';
import { SalespersonSummary, PaginatedResult, SalespersonListParams, SalespersonStatus } from './models';

export interface SalespersonGateway {
  listSalespersons(
    params: SalespersonListParams,
    signal?: AbortSignal
  ): Promise<PaginatedResult<SalespersonSummary>>;
  approveSalesperson(salespersonId: string): Promise<void>;
  blockSalesperson(salespersonId: string): Promise<void>;
  unblockSalesperson(salespersonId: string): Promise<void>;
  listSalespersonOrderIds(salespersonId: string, signal?: AbortSignal): Promise<string[]>;
  getSalespersonOrder(
    salespersonId: string,
    orderId: string,
    signal?: AbortSignal
  ): Promise<OrderDetail>;
}

import { apiGet, apiPut, extractPaginationMeta } from '../../api/helpers';

interface ApiSalesperson {
  id: string;
  name: string;
  phone: string;
  email: string;
  status: SalespersonStatus;
  orderCount: number;
  latestOrderIds?: string[];
  createdAt?: string;
  updatedAt?: string;
  approvedAt?: string;
  approvedBy?: string;
}

const mapSalesperson = (apiSp: ApiSalesperson): SalespersonSummary => ({
  id: apiSp.id,
  name: apiSp.name,
  phone: apiSp.phone,
  email: apiSp.email,
  status: apiSp.status,
  orderCount: apiSp.orderCount,
  createdAt: apiSp.createdAt,
  approvedAt: apiSp.approvedAt,
});

export class ApiSalespersonGateway implements SalespersonGateway {
  async listSalespersons(
    params: SalespersonListParams,
    signal?: AbortSignal
  ): Promise<PaginatedResult<SalespersonSummary>> {
    const queryParams = new URLSearchParams();
    queryParams.set('page', (params.page || 1).toString());
    queryParams.set('limit', (params.limit || 10).toString());
    if (params.search) queryParams.set('search', params.search);
    if (params.status) queryParams.set('status', params.status);

    const data = await apiGet<{ salespersons: ApiSalesperson[], meta?: { page: number; limit: number; total: number; totalPages: number } }>(`/salespersons?${queryParams.toString()}`, {
      signal,
    });

    const items = data.salespersons.map(mapSalesperson);
    const meta = extractPaginationMeta(data.meta, items.length, params.limit);
    return {
      items,
      ...meta,
    };
  }

  async approveSalesperson(salespersonId: string): Promise<void> {
    await apiPut(`/salespersons/${salespersonId}/approve`);
  }

  async blockSalesperson(salespersonId: string): Promise<void> {
    await apiPut(`/salespersons/${salespersonId}/block`);
  }

  async unblockSalesperson(salespersonId: string): Promise<void> {
    await apiPut(`/salespersons/${salespersonId}/unblock`);
  }

  async listSalespersonOrderIds(salespersonId: string, signal?: AbortSignal): Promise<string[]> {
    // We request a large enough limit to get all orders to keep the UI scrollable and simple.
    const queryParams = new URLSearchParams();
    queryParams.set('page', '1');
    queryParams.set('limit', '100');
    
    const data = await apiGet<{ orderIds: string[] }>(`/salespersons/${salespersonId}/order-ids?${queryParams.toString()}`, { signal });
    return data.orderIds || [];
  }

  async getSalespersonOrder(salespersonId: string, orderId: string, signal?: AbortSignal): Promise<OrderDetail> {
    const data = await apiGet<{ order: OrderDetail & { _id?: string } }>(`/salespersons/${salespersonId}/orders/${orderId}`, { signal });
    
    const mapOrder = (apiOrder: Record<string, unknown>): OrderDetail => {
      const { _id, orderId, products, ...rest } = apiOrder;
      return {
        ...rest,
        id: (_id as string) || (apiOrder.id as string),
        businessOrderId: (orderId as string) || (apiOrder.businessOrderId as string),
        subtotal: (apiOrder.subtotal as number) ?? (apiOrder.totalAmount as number) ?? 0,
        tax: (apiOrder.tax as number) ?? 0,
        discountTotal: (apiOrder.discountTotal as number) ?? 0,
        total: (apiOrder.total as number) ?? (apiOrder.totalAmount as number) ?? 0,
        invoiceUrl: (apiOrder.invoice as Record<string, string>)?.url || null,
        invoiceName: (apiOrder.invoice as Record<string, string>)?.originalName || null,
        invoiceSize: (apiOrder.invoice as Record<string, number>)?.size || null,
        items: (products as Record<string, unknown>[])?.map((p: Record<string, unknown>) => ({
          productId: String(p.productId),
          name: p.productName as string,
          imageUrl: (p.productImage as Record<string, string>)?.url || (p.productImage as string) || undefined,
          unitPrice: (p.price as number) ?? 0,
          originalPrice: (p.price as number) ?? 0,
          quantity: (p.quantity as number) ?? 0,
          subtotal: (p.subtotal as number) ?? 0,
          sku: 'N/A'
        })) || (apiOrder.items as Record<string, unknown>[]) || [],
      } as OrderDetail;
    };
    
    return mapOrder(data.order as unknown as Record<string, unknown>);
  }
}

export class MockSalespersonGateway implements SalespersonGateway {
  private salespersons: SalespersonSummary[] = [];
  private orderGateway: MockOrderGateway;

  constructor() {
    this.salespersons = [
      {
        id: 'sp-1',
        name: 'Alice Smith',
        phone: '555-0101',
        email: 'alice@example.com',
        status: 'pending',
        orderCount: 0,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'sp-2',
        name: 'Bob Johnson',
        phone: '555-0102',
        email: 'bob@example.com',
        status: 'active',
        orderCount: 2,
        createdAt: new Date(Date.now() - 86400000).toISOString(),
        approvedAt: new Date(Date.now() - 43200000).toISOString(),
      },
      {
        id: 'sp-3',
        name: 'Charlie Davis',
        phone: '555-0103',
        email: 'charlie@example.com',
        status: 'blocked',
        orderCount: 1,
        createdAt: new Date(Date.now() - 172800000).toISOString(),
        approvedAt: new Date(Date.now() - 86400000).toISOString(),
      },
    ];
    this.orderGateway = new MockOrderGateway();
  }

  async listSalespersons(
    params: SalespersonListParams
  ): Promise<PaginatedResult<SalespersonSummary>> {
    const { page = 1, limit = 10, search, status } = params;

    let filtered = this.salespersons;

    if (status) {
      filtered = filtered.filter((s) => s.status === status);
    }

    if (search) {
      const lowerSearch = search.toLowerCase();
      filtered = filtered.filter(
        (s) =>
          s.name.toLowerCase().includes(lowerSearch) ||
          s.email.toLowerCase().includes(lowerSearch) ||
          s.phone.includes(lowerSearch)
      );
    }

    const startIndex = (page - 1) * limit;
    const items = filtered.slice(startIndex, startIndex + limit);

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

  async approveSalesperson(salespersonId: string): Promise<void> {
    const sp = this.salespersons.find((s) => s.id === salespersonId);
    if (!sp) throw new Error('Not found');
    if (sp.status !== 'pending') throw new Error('Salesperson is already approved or blocked');
    sp.status = 'active';
    sp.approvedAt = new Date().toISOString();
  }

  async blockSalesperson(salespersonId: string): Promise<void> {
    const sp = this.salespersons.find((s) => s.id === salespersonId);
    if (!sp) throw new Error('Not found');
    if (sp.status !== 'active') throw new Error('Salesperson is not active');
    sp.status = 'blocked';
  }

  async unblockSalesperson(salespersonId: string): Promise<void> {
    const sp = this.salespersons.find((s) => s.id === salespersonId);
    if (!sp) throw new Error('Not found');
    if (sp.status !== 'blocked') throw new Error('Salesperson is not blocked');
    sp.status = 'active';
  }

  async listSalespersonOrderIds(salespersonId: string): Promise<string[]> {
    const sp = this.salespersons.find((s) => s.id === salespersonId);
    if (!sp) throw new Error('Not found');
    // Using mock orders from orderGateway for active/blocked salespersons
    if (sp.status === 'pending') return [];

    // For Mock, if it's Bob (sp-2) we return both mock orders, for Charlie we return one.
    if (sp.id === 'sp-2') return ['ord-1', 'ord-2'];
    if (sp.id === 'sp-3') return ['ord-1'];
    return [];
  }

  async getSalespersonOrder(salespersonId: string, orderId: string): Promise<OrderDetail> {
    const sp = this.salespersons.find((s) => s.id === salespersonId);
    if (!sp) throw new Error('Not found');

    const allowedOrderIds = await this.listSalespersonOrderIds(salespersonId);
    if (!allowedOrderIds.includes(orderId)) {
      throw new Error('Order not found or access denied for this salesperson');
    }

    const order = await this.orderGateway.getOrder(orderId);
    // Explicitly inject salesperson context to mimic what backend would do
    order.placedBy = 'salesperson';
    order.salespersonName = sp.name;
    return order;
  }
}

// Test adapters simulate documented frontend scenarios and are injected only within tests.
// Normal runtime uses integration-pending adapters.
export const salespersonGateway: SalespersonGateway = new ApiSalespersonGateway();
