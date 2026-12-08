import { getServiceSupabase } from '../lib/supabase.js';
import type { NotificationItem } from '../../shared/types.js';

export async function createNotification(input: {
  user_id: string;
  type: NotificationItem['type'];
  title: string;
  body: string;
  link_path?: string | null;
}): Promise<void> {
  try {
    const supabase = getServiceSupabase();
    await supabase.from('notifications').insert({
      user_id: input.user_id,
      type: input.type,
      title: input.title,
      body: input.body,
      link_path: input.link_path ?? null,
    });
  } catch (err) {
    console.error('[Notification Error]', err instanceof Error ? err.message : err);
  }
}

export async function logAdminAudit(input: {
  actor_id: string;
  action: string;
  target_type: string;
  target_id: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const supabase = getServiceSupabase();
    await supabase.from('admin_audit_logs').insert({
      actor_id: input.actor_id,
      action: input.action,
      target_type: input.target_type,
      target_id: input.target_id,
      metadata: input.metadata ?? {},
    });
  } catch (err) {
    console.error('[Audit Log Error]', err instanceof Error ? err.message : err);
  }
}
