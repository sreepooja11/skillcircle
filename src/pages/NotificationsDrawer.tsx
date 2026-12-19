import { useEffect, useState } from 'react';
import { X, CheckCheck } from 'lucide-react';
import { api } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { timeAgo } from '../lib/format.ts';
import type { NotificationItem } from '../types.ts';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (n: NotificationItem) => void;
}

export function NotificationsDrawer({ open, onClose, onNavigate }: NotificationsDrawerProps) {
  const { user, setUnreadNotifications } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    setLoading(true);
    api<{ notifications: NotificationItem[] }>('/api/users/me/notifications')
      .then((res) => setItems(res.notifications))
      .finally(() => setLoading(false));
  }, [open, user]);

  if (!open) return null;

  const markAllRead = async () => {
    await api('/api/users/me/notifications/read-all', { method: 'POST' });
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadNotifications(0);
  };

  const handleOpen = async (n: NotificationItem) => {
    if (!n.read) {
      await api(`/api/users/me/notifications/${n.id}/read`, { method: 'POST' });
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      setUnreadNotifications((c) => Math.max(0, c - 1));
    }
    onNavigate(n);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex justify-end bg-[#0E0D15]/45 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md h-full bg-white dark:bg-[#171522] border-l border-[#E8E6F2] dark:border-[#262338] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#EAE8F3] dark:border-[#262338]">
          <h2 className="font-display font-semibold text-base">Notifications</h2>
          <div className="flex items-center gap-2">
            {items.some((i) => !i.read) && (
              <button
                onClick={markAllRead}
                className="text-xs font-medium text-[#5B3FD9] dark:text-[#A998FA] inline-flex items-center gap-1 hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Mark all read
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-[#F3F1FA] dark:hover:bg-[#232034]"
              aria-label="Close notifications"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#F1EFF8] dark:divide-[#242136]">
          {loading ? (
            <p className="p-5 text-xs text-[#6E6982]">Loading...</p>
          ) : items.length === 0 ? (
            <p className="p-8 text-sm text-[#6E6982] text-center">You are all caught up.</p>
          ) : (
            items.map((n) => (
              <button
                key={n.id}
                onClick={() => handleOpen(n)}
                className={`w-full p-4 text-left transition-colors ${
                  n.read
                    ? 'hover:bg-[#FAFAFC] dark:hover:bg-[#1B1829]'
                    : 'bg-[#F5F2FD] dark:bg-[#211D35] hover:bg-[#EEE9FC] dark:hover:bg-[#282340]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium text-[#14121E] dark:text-[#F4F3F8]">{n.title}</p>
                  <span className="text-[11px] text-[#7A758E] shrink-0 tabular-nums">{timeAgo(n.createdAt)}</span>
                </div>
                <p className="text-xs text-[#66617A] dark:text-[#A39EB8] mt-1 leading-relaxed">{n.body}</p>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
