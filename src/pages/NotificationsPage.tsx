import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';
import { ListSkeleton } from '../components/ui/Skeletons';
import { EmptyState } from '../components/ui/EmptyState';
import { PageTransition } from '../components/ui/MotionPrimitives';
import {
  Bell,
  CheckCheck,
  MessageSquare,
  PackageCheck,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { NotificationItem } from '@shared/types';

function NotificationIcon({ type }: { type: NotificationItem['type'] }) {
  switch (type) {
    case 'new_match':
      return <Sparkles className="h-4 w-4 text-[var(--primary)]" />;
    case 'verification_request':
    case 'verification_result':
      return <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />;
    case 'new_message':
      return <MessageSquare className="h-4 w-4 text-[var(--secondary)]" />;
    case 'recovery_update':
    case 'item_recovered':
      return <PackageCheck className="h-4 w-4 text-[var(--success)]" />;
    default:
      return <Bell className="h-4 w-4 text-[var(--primary)]" />;
  }
}

export function NotificationsPage() {
  const { profile } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await apiRequest<NotificationItem[]>('/notifications');
      setItems(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    if (!supabase || !profile) return;
    const ch = supabase
      .channel(`notif-page-${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${profile.id}`,
        },
        () => load()
      )
      .subscribe();
    return () => {
      supabase?.removeChannel(ch);
    };
  }, [load, profile]);

  const markRead = async (id: string) => {
    await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  };

  const markAllRead = async () => {
    await apiRequest('/notifications/read-all', { method: 'POST' });
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <ListSkeleton rows={4} />
      </div>
    );
  }

  return (
    <PageTransition className="mx-auto max-w-3xl px-4 py-7 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight">
            Notifications
          </h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            Real-time alerts for matches, verifications, messages, and recoveries.
          </p>
        </div>
        {items.some((n) => !n.is_read) && (
          <button type="button" onClick={markAllRead} className="trace-btn-secondary text-xs">
            <CheckCheck className="h-4 w-4" /> Mark all read
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="You're all caught up"
          description="Notifications appear here when AI detects a match, verification updates, or a message arrives."
          actionLabel="Explore Items"
          actionTo="/explorer"
        />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div
              key={n.id}
              className="trace-card p-4 flex items-start justify-between gap-4 transition-opacity"
              style={{
                opacity: n.is_read ? 0.78 : 1,
                borderLeft: n.is_read ? undefined : '4px solid var(--primary)',
              }}
            >
              <div className="flex items-start gap-3">
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl mt-0.5"
                  style={{ backgroundColor: 'var(--surface-muted)' }}
                >
                  <NotificationIcon type={n.type} />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold">{n.title}</p>
                  <p className="text-sm text-[var(--muted)]">{n.body}</p>
                  <div className="flex items-center gap-3 text-xs text-[var(--muted)] pt-1">
                    <span>{new Date(n.created_at).toLocaleString()}</span>
                    {n.link_path && (
                      <Link
                        to={n.link_path}
                        onClick={() => !n.is_read && markRead(n.id)}
                        className="font-semibold text-[var(--primary)] hover:underline"
                      >
                        Open
                      </Link>
                    )}
                  </div>
                </div>
              </div>
              {!n.is_read && (
                <button
                  type="button"
                  onClick={() => markRead(n.id)}
                  className="text-xs font-semibold text-[var(--accent)] hover:underline shrink-0 cursor-pointer"
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </PageTransition>
  );
}
