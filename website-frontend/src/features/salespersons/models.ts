export type SalespersonStatus = 'pending' | 'active' | 'blocked';

export interface SalespersonSummary {
  id: string;
  name: string;
  phone: string;
  email: string;
  status: SalespersonStatus;
  orderCount: number;
  createdAt?: string;
  approvedAt?: string;
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  pageSize?: number;
  totalCount?: number;
}

export interface SalespersonListParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: SalespersonStatus;
}
