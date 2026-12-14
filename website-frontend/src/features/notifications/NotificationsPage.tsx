import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { notificationGateway } from './gateway';
import { notificationKeys } from './query-keys';
import { PageHeader } from '../../components/layout/PageHeader';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Pagination } from '../../components/data-table/Pagination';
import { PageLoadingState, ErrorState, EmptyState } from '../../components/feedback/FeedbackStates';
import { Bell, Check, CheckCheck, Package, ShoppingCart, UserPlus } from 'lucide-react';
import { AdminNotification } from './models';
import { Link } from 'react-router-dom';

export function NotificationsPage() {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const queryClient = useQueryClient();

  const queryParams = { page, limit, isRead: filter === 'unread' ? false : undefined };
  const queryKeyStr = JSON.stringify(queryParams);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: notificationKeys.list(queryKeyStr),
    queryFn: () => notificationGateway.listNotifications(queryParams),
  });

  const markReadMut = useMutation({
    mutationFn: (id: string) => notificationGateway.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });

  const markAllReadMut = useMutation({
    mutationFn: () => notificationGateway.markAllRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });

  const getIcon = (type: AdminNotification['type']) => {
    switch (type) {
      case 'SALESPERSON_PENDING':
        return <UserPlus className="h-5 w-5 text-primary" />;
      case 'NEW_ORDER':
        return <ShoppingCart className="h-5 w-5 text-info" />;
      case 'LOW_STOCK':
      case 'OUT_OF_STOCK':
        return <Package className="h-5 w-5 text-warning" />;
      default:
        return <Bell className="h-5 w-5 text-text-muted" />;
    }
  };

  const getLink = (notif: AdminNotification) => {
    if (!notif.referenceId) return null;
    switch (notif.type) {
      case 'SALESPERSON_PENDING':
        return `/salespersons?search=${notif.referenceId}`; // best approximation since we don't have details page
      case 'NEW_ORDER':
        return `/orders/${notif.referenceId}`; // Wait, referenceId for NEW_ORDER is businessOrderId?
      case 'LOW_STOCK':
      case 'OUT_OF_STOCK':
        return `/products`; // best approximation
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6 pb-20">
      <div className="flex items-start justify-between flex-wrap gap-4">
        <PageHeader title="Notifications" description="View and manage system alerts." />
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={() => markAllReadMut.mutate()}
            disabled={markAllReadMut.isPending || data?.meta.total === 0}
            icon={<CheckCheck className="h-4 w-4" />}
          >
            Mark all read
          </Button>
        </div>
      </div>

      <Card>
        <div className="border-b border-border-default px-6 py-4 flex gap-4">
          <button
            className={`text-sm font-medium ${filter === 'all' ? 'text-primary underline' : 'text-text-secondary hover:text-text-primary'}`}
            onClick={() => { setFilter('all'); setPage(1); }}
          >
            All
          </button>
          <button
            className={`text-sm font-medium ${filter === 'unread' ? 'text-primary underline' : 'text-text-secondary hover:text-text-primary'}`}
            onClick={() => { setFilter('unread'); setPage(1); }}
          >
            Unread
          </button>
        </div>
        
        {isLoading ? (
          <PageLoadingState />
        ) : isError ? (
          <ErrorState message={error instanceof Error ? error.message : 'Error loading notifications'} onRetry={() => refetch()} />
        ) : !data || data.notifications.length === 0 ? (
          <EmptyState title="No notifications" description={filter === 'unread' ? "You're all caught up!" : "No notifications found."} />
        ) : (
          <div className="divide-y divide-border-default">
            {data.notifications.map((notif) => {
              const link = getLink(notif);
              return (
                <div key={notif._id} className={`p-4 flex gap-4 ${!notif.isRead ? 'bg-primary/5' : ''}`}>
                  <div className="shrink-0 mt-1">
                    {getIcon(notif.type)}
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between items-start gap-4">
                      <h4 className={`text-sm font-medium ${!notif.isRead ? 'text-text-primary' : 'text-text-secondary'}`}>
                        {notif.title}
                      </h4>
                      <div className="text-xs text-text-muted whitespace-nowrap">
                        {new Date(notif.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <p className={`text-sm mt-1 ${!notif.isRead ? 'text-text-secondary' : 'text-text-muted'}`}>
                      {notif.message}
                    </p>
                    
                    <div className="flex gap-4 mt-3 items-center">
                      {link && (
                        <Link to={link} className="text-xs font-medium text-primary hover:underline">
                          View details
                        </Link>
                      )}
                      {!notif.isRead && (
                        <button
                          onClick={() => markReadMut.mutate(notif._id)}
                          className="text-xs font-medium text-text-muted hover:text-text-primary flex items-center gap-1"
                          disabled={markReadMut.isPending}
                        >
                          <Check className="h-3 w-3" /> Mark read
                        </button>
                      )}
                      {notif.isRead && notif.readAt && (
                        <span className="text-xs text-text-muted">
                          Read at {new Date(notif.readAt).toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        
        {data && data.meta.totalPages > 1 && (
          <div className="p-4 border-t border-border-default">
            <Pagination
              currentPage={data.meta.page}
              totalPages={data.meta.totalPages}
              pageSize={data.meta.limit}
              onPageChange={setPage}
              onPageSizeChange={(size) => { setLimit(size); setPage(1); }}
            />
          </div>
        )}
      </Card>
    </div>
  );
}
