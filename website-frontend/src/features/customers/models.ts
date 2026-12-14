export type CustomerCategory = 'A' | 'B' | 'C';

export interface CustomerSummary {
  id: string;
  name: string; // Name or shop name
  phone: string;
  email?: string;
  profileImage?: string;
  document?: string;
  panGst?: string;
  category: CustomerCategory;
}

export interface CustomerDetail extends CustomerSummary {
  createdDate?: string;
  activeState?: boolean;
}

export interface CustomerListParams {
  page: number;
  limit: number;
  search?: string;
  category?: CustomerCategory;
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
