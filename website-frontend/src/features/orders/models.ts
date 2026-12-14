export type OrderStatus = 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';
export type PaymentStatus = 'pending' | 'paid' | 'partially_paid';
export type PlacedBy = 'customer' | 'salesperson';
export type ReservationStatus = 'none' | 'active' | 'consumed' | 'released' | 'expired';

export interface OrderReservation {
  status: ReservationStatus;
  reservedAt: string | null;
  expiresAt: string | null;
  completedAt: string | null;
  reason: string | null;
}

export interface ProductSnapshotLine {
  productId: string;
  name: string;
  sku?: string;
  imageUrl?: string;
  unitPrice: number;
  originalPrice?: number;
  quantity: number;
  availableQuantity?: number;
  subtotal: number;
}

export interface OrderSummary {
  id: string; // Opaque route/resource ID
  businessOrderId: string; // Displayed business order ID
  customerName: string; // Customer/shop name
  productSummary: string; // E.g. "First Product Name + 2 more"
  totalQuantity: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  invoiceStatus: 'none' | 'uploaded';
  reservation?: OrderReservation;
  createdAt: string; // ISO 8601 date-time string
}

export interface OrderDetail {
  id: string;
  businessOrderId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  placedBy: PlacedBy;
  salespersonName: string | null; // Null if placed by customer
  items: ProductSnapshotLine[];
  totalQuantity: number;
  subtotal: number;
  tax: number;
  discountTotal: number;
  total: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  invoiceUrl: string | null; // URL or null if none
  invoiceName: string | null; // e.g. "Invoice-2023.pdf"
  invoiceMimeType: string | null;
  invoiceSize: number | null;
  adminNote: string | null;
  reservation?: OrderReservation;
  createdAt: string;
  updatedAt?: string;
}

export interface OrderListParams {
  page: number;
  limit: number;
  search?: string;
  orderStatus?: OrderStatus | '';
  paymentStatus?: PaymentStatus | '';
  placedBy?: PlacedBy | '';
}

export interface UpdateOrderQuantitiesRequest {
  quantities: { productId: string; quantity: number }[];
  updatedAt?: string;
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
