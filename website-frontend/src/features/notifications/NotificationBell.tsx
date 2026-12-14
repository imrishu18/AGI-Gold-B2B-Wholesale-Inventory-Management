import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { notificationGateway } from './gateway';
import { notificationKeys } from './query-keys';
import { Bell, Package, ShoppingCart, UserPlus, CheckCheck, ExternalLink, AlertTriangle } from 'lucide-react';
import { AdminNotification } from './models';
import { useNavigate } from 'react-router-dom';

type FilterTab = 'all' | 'unread' | 'orders' | 'stock' | 'team';

function cleanNotificationText(text: string): string {
  if (!text) return '';
  return text
    .replace(/\bRef:\s*[a-zA-Z0-9_-]+\b/gi, '')
    .replace(/\b(ID|ObjectId):\s*[a-fA-F0-9]{24}\b/gi, '')
    .replace(/\b[a-fA-F0-9]{24}\b/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function NotificationBell() {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data: countData } = useQuery({
    queryKey: notificationKeys.unreadCount(),
    queryFn: () => notificationGateway.getUnreadCount(),
    refetchInterval: 15000,
  });

  const unreadCount = countData?.unreadCount ?? 0;

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: notificationKeys.list('popover-panel'),
    queryFn: () => notificationGateway.listNotifications({ page: 1, limit: 50 }),
    enabled: isOpen,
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

  const filteredNotifications = useMemo(() => {
    if (!data?.notifications) return [];
    const list = data.notifications;
    switch (activeTab) {
      case 'unread':
        return list.filter((n) => !n.isRead);
      case 'orders':
        return list.filter((n) => n.type === 'NEW_ORDER');
      case 'stock':
        return list.filter((n) => n.type === 'LOW_STOCK' || n.type === 'OUT_OF_STOCK');
      case 'team':
        return list.filter((n) => n.type === 'SALESPERSON_PENDING');
      default:
        return list;
    }
  }, [data?.notifications, activeTab]);

  const getIcon = (type: AdminNotification['type']) => {
    switch (type) {
      case 'SALESPERSON_PENDING':
        return (
          <div className="h-8 w-8 rounded-full bg-purple-50 text-purple-600 border border-purple-200 flex items-center justify-center shrink-0 shadow-sm">
            <UserPlus className="h-4 w-4" />
          </div>
        );
      case 'NEW_ORDER':
        return (
          <div className="h-8 w-8 rounded-full bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center shrink-0 shadow-sm">
            <ShoppingCart className="h-4 w-4" />
          </div>
        );
      case 'LOW_STOCK':
        return (
          <div className="h-8 w-8 rounded-full bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0 shadow-sm">
            <AlertTriangle className="h-4 w-4" />
          </div>
        );
      case 'OUT_OF_STOCK':
        return (
          <div className="h-8 w-8 rounded-full bg-red-50 text-red-600 border border-red-200 flex items-center justify-center shrink-0 shadow-sm">
            <Package className="h-4 w-4" />
          </div>
        );
      default:
        return (
          <div className="h-8 w-8 rounded-full bg-slate-100 text-slate-600 border border-slate-200 flex items-center justify-center shrink-0 shadow-sm">
            <Bell className="h-4 w-4" />
          </div>
        );
    }
  };

  const getLink = (notif: AdminNotification) => {
    if (!notif.referenceId) return null;
    switch (notif.type) {
      case 'SALESPERSON_PENDING':
        return `/salespersons?search=${notif.referenceId}`;
      case 'NEW_ORDER':
        return `/orders/${notif.referenceId}`;
      case 'LOW_STOCK':
      case 'OUT_OF_STOCK':
        return `/products`;
      default:
        return null;
    }
  };

  const handleNotificationClick = (notif: AdminNotification) => {
    if (!notif.isRead) {
      markReadMut.mutate(notif._id);
    }
    const targetUrl = getLink(notif);
    if (targetUrl) {
      setIsOpen(false);
      navigate(targetUrl);
    }
  };

  const tabs: { id: FilterTab; label: string; count?: number }[] = [
    { id: 'all', label: 'All', count: data?.notifications.length },
    { id: 'unread', label: 'Unread', count: unreadCount },
    { id: 'orders', label: 'Orders', count: data?.notifications.filter(n => n.type === 'NEW_ORDER').length },
    { id: 'stock', label: 'Stock', count: data?.notifications.filter(n => n.type === 'LOW_STOCK' || n.type === 'OUT_OF_STOCK').length },
    { id: 'team', label: 'Team', count: data?.notifications.filter(n => n.type === 'SALESPERSON_PENDING').length },
  ];

  return (
    <div className="relative inline-block text-left">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-primary/20"
        aria-label="Notifications"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 h-4 min-w-[16px] px-1 bg-red-600 text-white font-bold text-[10px] leading-4 text-center rounded-full ring-2 ring-white shadow-sm animate-pulse">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute right-0 mt-2 w-[420px] sm:w-[440px] h-[520px] max-h-[90vh] rounded-2xl border border-border-default bg-surface shadow-2xl z-50 overflow-hidden flex flex-col ring-1 ring-black/5 animate-in fade-in-0 zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border-default px-5 py-3.5 bg-slate-50/80 backdrop-blur-sm shrink-0">
              <div className="flex items-center gap-2.5">
                <h3 className="font-bold text-base text-text-primary tracking-tight">Notifications</h3>
                {unreadCount > 0 && (
                  <span className="bg-primary/10 text-primary text-xs font-bold px-2 py-0.5 rounded-full border border-primary/20">
                    {unreadCount} new
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  onClick={() => markAllReadMut.mutate()}
                  disabled={markAllReadMut.isPending}
                  className="flex items-center gap-1.5 text-xs text-primary font-semibold hover:text-primary-dark transition-colors disabled:opacity-50 hover:bg-primary/5 px-2 py-1 rounded-md"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all as read
                </button>
              )}
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center gap-1 px-4 py-2 border-b border-border-default bg-surface overflow-x-auto shrink-0 no-scrollbar">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                    activeTab === tab.id
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-text-secondary hover:text-text-primary hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                  {tab.count !== undefined && tab.count > 0 && (
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                      activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                    }`}>
                      {tab.count}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* Notification List */}
            <div className="flex-1 overflow-y-auto divide-y divide-border-default/60">
              {isLoading ? (
                <div className="flex flex-col items-center justify-center h-full text-text-muted gap-2">
                  <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs font-medium">Loading activity...</span>
                </div>
              ) : isError ? (
                <div className="flex flex-col items-center justify-center h-full p-6 text-center">
                  <AlertTriangle className="h-8 w-8 text-danger mb-2 opacity-80" />
                  <p className="text-sm font-semibold text-text-primary mb-1">Failed to load notifications</p>
                  <button
                    onClick={() => refetch()}
                    className="mt-2 text-xs bg-slate-100 hover:bg-slate-200 text-text-primary px-3 py-1.5 rounded-lg font-semibold transition-colors"
                  >
                    Try Again
                  </button>
                </div>
              ) : filteredNotifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full p-6 text-center">
                  <div className="h-12 w-12 rounded-full bg-slate-50 border border-slate-200 flex items-center justify-center mb-3 text-slate-400 shadow-inner">
                    <Bell className="h-6 w-6 opacity-60" />
                  </div>
                  <p className="text-sm font-bold text-text-primary">No notifications found</p>
                  <p className="text-xs text-text-muted mt-1 max-w-[200px]">
                    {activeTab === 'unread' ? "You're all caught up! Great job." : `No recent activity in this category.`}
                  </p>
                </div>
              ) : (
                filteredNotifications.map((notif) => {
                  const targetUrl = getLink(notif);
                  return (
                    <div
                      key={notif._id}
                      onClick={() => handleNotificationClick(notif)}
                      className={`p-4 transition-all flex gap-3.5 group relative ${
                        !notif.isRead
                          ? 'bg-blue-50/40 hover:bg-blue-50/70 cursor-pointer'
                          : targetUrl
                          ? 'hover:bg-slate-50 cursor-pointer'
                          : 'hover:bg-slate-50/50'
                      }`}
                    >
                      {getIcon(notif.type)}
                      
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-2 mb-0.5">
                          <h4 className={`text-xs truncate ${!notif.isRead ? 'text-text-primary font-bold' : 'text-text-secondary font-semibold'}`}>
                            {cleanNotificationText(notif.title)}
                          </h4>
                          <span className="text-[10px] text-text-muted shrink-0 font-medium">
                            {new Date(notif.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        
                        <p className={`text-xs leading-relaxed break-words line-clamp-2 ${!notif.isRead ? 'text-slate-700 font-medium' : 'text-text-muted'}`}>
                          {cleanNotificationText(notif.message)}
                        </p>
                        
                        {targetUrl && (
                          <div className="flex items-center gap-1.5 mt-2">
                            <span className="text-[10px] bg-white border border-slate-200 text-primary px-2 py-0.5 rounded-md font-semibold shadow-2xs flex items-center gap-1 group-hover:border-primary/40 transition-colors">
                              View details
                              <ExternalLink className="h-2.5 w-2.5 text-primary" />
                            </span>
                          </div>
                        )}
                      </div>

                      {!notif.isRead && (
                        <div className="shrink-0 self-start mt-1">
                          <span className="h-2 w-2 rounded-full bg-blue-600 block ring-4 ring-blue-100" aria-label="Unread" />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
