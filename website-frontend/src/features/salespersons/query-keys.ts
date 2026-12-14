import { SalespersonListParams } from './models';

export const salespersonKeys = {
  all: ['salespersons'] as const,
  lists: () => [...salespersonKeys.all, 'list'] as const,
  list: (params: SalespersonListParams) => [...salespersonKeys.lists(), params] as const,
  orderIds: (salespersonId: string) => [...salespersonKeys.all, 'orderIds', salespersonId] as const,
  orderDetail: (salespersonId: string, orderId: string) =>
    [...salespersonKeys.all, 'order', salespersonId, orderId] as const,
};
