import { apiGet, apiPut, extractPaginationMeta } from '../../api/helpers';
import { NormalizedApiError } from '../../api/errors';
import {
  CustomerSummary,
  CustomerDetail,
  CustomerListParams,
  PaginatedResult,
  CustomerCategory,
} from './models';

export interface CustomerGateway {
  listCustomers(
    params: CustomerListParams,
    signal?: AbortSignal
  ): Promise<PaginatedResult<CustomerSummary>>;
  getCustomer(id: string, signal?: AbortSignal): Promise<CustomerDetail>;
  changeCustomerCategory(id: string, category: CustomerCategory): Promise<void>;
}

export class MockCustomerGateway implements CustomerGateway {
  private customers: CustomerDetail[] = [
    {
      id: 'cust-1',
      name: 'Hardware Hub Pvt Ltd',
      phone: '+1 555-0192',
      email: 'contact@hardwarehub.example.com',
      profileImage:
        'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?auto=format&fit=crop&q=80&w=200',
      document: 'https://example.com/docs/gst-hardware-hub.pdf',
      panGst: '22AAAAA0000A1Z5',
      category: 'A',
      createdDate: new Date('2023-01-15T10:00:00Z').toISOString(),
      activeState: true,
    },
    {
      id: 'cust-2',
      name: 'City Builders & Co.',
      phone: '+1 555-8374',
      panGst: '33BBBBB1111B2Z6',
      category: 'B',
      createdDate: new Date('2023-05-20T14:30:00Z').toISOString(),
      activeState: true,
    },
    {
      id: 'cust-3',
      name: 'Doe Retail',
      phone: '+1 555-9283',
      email: 'john@doeretail.example.com',
      category: 'C',
      createdDate: new Date('2024-02-10T09:15:00Z').toISOString(),
      activeState: false,
    },
  ];

  private async simulateNetworkDelay(ms: number = 300, signal?: AbortSignal) {
    if (import.meta.env.MODE === 'test') return;
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, ms);
      if (signal) {
        signal.addEventListener('abort', () => {
          clearTimeout(timer);
          reject(new DOMException('Aborted', 'AbortError'));
        });
      }
    });
  }

  async listCustomers(
    params: CustomerListParams,
    signal?: AbortSignal
  ): Promise<PaginatedResult<CustomerSummary>> {
    await this.simulateNetworkDelay(500, signal);

    let filtered = [...this.customers];

    if (params.search) {
      const q = params.search.toLowerCase();
      filtered = filtered.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.phone.includes(q) ||
          c.email?.toLowerCase().includes(q) ||
          c.panGst?.toLowerCase().includes(q)
      );
    }
    if (params.category) {
      filtered = filtered.filter((c) => c.category === params.category);
    }

    const totalCount = filtered.length;
    const page = params.page > 0 ? params.page : 1;
    const limit = params.limit > 0 ? params.limit : 10;
    const totalPages = Math.ceil(totalCount / limit) || 1;

    const start = (page - 1) * limit;
    const paginated = filtered.slice(start, start + limit);

    return {
      items: paginated,
      page,
      limit,
      total: totalCount,
      totalPages,
      pageSize: limit,
      totalCount,
    };
  }

  async getCustomer(id: string, signal?: AbortSignal): Promise<CustomerDetail> {
    await this.simulateNetworkDelay(300, signal);
    const customer = this.customers.find((c) => c.id === id);
    if (!customer) {
      throw new NormalizedApiError('NOT_FOUND', 'Customer not found.');
    }
    return { ...customer };
  }

  async changeCustomerCategory(id: string, category: CustomerCategory): Promise<void> {
    await this.simulateNetworkDelay(800);
    const index = this.customers.findIndex((c) => c.id === id);
    if (index === -1) {
      throw new NormalizedApiError('NOT_FOUND', 'Customer not found.');
    }
    this.customers[index] = { ...this.customers[index], category };
  }
}

export interface ApiCustomer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  profilePic?: { url: string; publicId: string };
  document?: {
    url: string;
    publicId: string;
    originalName?: string;
    fileType?: string;
    size?: number;
  };
  panOrGst?: string;
  category: CustomerCategory;
  role: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

function mapCustomer(api: ApiCustomer): CustomerDetail {
  return {
    id: api.id,
    name: api.name,
    phone: api.phone,
    email: api.email,
    profileImage: api.profilePic?.url,
    document: api.document?.url,
    panGst: api.panOrGst,
    category: api.category,
    createdDate: api.createdAt,
    activeState: api.isActive,
  };
}

export class ApiCustomerGateway implements CustomerGateway {
  async listCustomers(
    params: CustomerListParams,
    signal?: AbortSignal
  ): Promise<PaginatedResult<CustomerSummary>> {
    const queryParams = new URLSearchParams();
    queryParams.set('page', params.page.toString());
    queryParams.set('limit', params.limit.toString());
    if (params.search) queryParams.set('search', params.search);
    if (params.category) queryParams.set('category', params.category);

    const data = await apiGet<{ customers: ApiCustomer[], meta?: { page: number; limit: number; total: number; totalPages: number } }>(`/customers?${queryParams.toString()}`, {
      signal,
    });

    const items = (data.customers || []).map(mapCustomer);
    const meta = extractPaginationMeta(data.meta, items.length, params.limit);
    return {
      items,
      ...meta,
    };
  }

  async getCustomer(id: string, signal?: AbortSignal): Promise<CustomerDetail> {
    const data = await apiGet<{ customer: ApiCustomer }>(`/customers/${id}`, { signal });
    return mapCustomer(data.customer);
  }

  async changeCustomerCategory(id: string, category: CustomerCategory): Promise<void> {
    await apiPut(`/customers/${id}/category`, { category });
  }
}

// Runtime enforcement: Always use the safe API gateway in actual execution
export const customerGateway: CustomerGateway = new ApiCustomerGateway();
