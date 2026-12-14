import { apiGet, apiPut } from '../../api/helpers';
import { NotificationsPaginatedResult, AdminNotification } from './models';

export const notificationGateway = {
  listNotifications: async (params: { page: number; limit: number; isRead?: boolean; type?: AdminNotification['type'] }) => {
    const query = new URLSearchParams();
    query.set('page', params.page.toString());
    query.set('limit', params.limit.toString());
    if (params.isRead !== undefined) {
      query.set('isRead', params.isRead.toString());
    }
    if (params.type) {
      query.set('type', params.type);
    }
    
    return apiGet<NotificationsPaginatedResult>(`/admin/notifications?${query.toString()}`);
  },
  
  getUnreadCount: async () => {
    return apiGet<{ unreadCount: number }>('/admin/notifications/unread-count');
  },
  
  markRead: async (id: string) => {
    return apiPut<void, { notification: AdminNotification }>(`/admin/notifications/${id}/read`);
  },
  
  markAllRead: async () => {
    return apiPut<void, { modifiedCount: number }>('/admin/notifications/read-all');
  }
};
