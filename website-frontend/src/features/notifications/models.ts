export interface AdminNotification {
  _id: string;
  type: 'SALESPERSON_PENDING' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'NEW_ORDER';
  title: string;
  message: string;
  isRead: boolean;
  readAt?: string;
  referenceId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationsPaginatedResult {
  notifications: AdminNotification[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
