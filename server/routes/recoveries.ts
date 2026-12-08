import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getServiceSupabase } from '../lib/supabase.js';
import { HttpError } from '../middleware/errorHandler.js';
import { scheduleRecoverySchema } from '../validation/schemas.js';
import { createNotification } from '../services/notificationService.js';

export const recoveriesRouter = Router();

recoveriesRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const uid = req.user!.id;

    let query = supabase
      .from('recovery_records')
      .select('*, lost_reports(id, title, category), found_reports(id, title, custody_status, found_location)')
      .order('updated_at', { ascending: false });

    if (req.user!.role !== 'admin') {
      query = query.or(`owner_id.eq.${uid},finder_id.eq.${uid}`);
    }

    const { data, error } = await query;
    if (error) {
      throw new HttpError(500, 'FETCH_RECOVERIES_FAILED', 'Failed to fetch recovery records.');
    }

    res.json({ success: true, data: data ?? [] });
  } catch (err) {
    next(err);
  }
});

recoveriesRouter.patch('/:id/schedule', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = scheduleRecoverySchema.parse(req.body);
    const supabase = getServiceSupabase();

    const { data: rec } = await supabase
      .from('recovery_records')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (!rec) throw new HttpError(404, 'NOT_FOUND', 'Recovery record not found.');
    const uid = req.user!.id;
    if (rec.owner_id !== uid && rec.finder_id !== uid && req.user!.role !== 'admin') {
      throw new HttpError(403, 'FORBIDDEN', 'Not authorized to schedule this recovery.');
    }

    const { data: updated, error } = await supabase
      .from('recovery_records')
      .update({
        handoff_location: parsed.handoff_location,
        handoff_scheduled_at: parsed.handoff_scheduled_at ?? null,
        handoff_notes: parsed.handoff_notes ?? null,
      })
      .eq('id', rec.id)
      .select('*')
      .single();

    if (error || !updated) {
      throw new HttpError(500, 'SCHEDULE_FAILED', 'Failed to update recovery schedule.');
    }

    await supabase
      .from('matches')
      .update({ status: 'recovery_in_progress' })
      .eq('id', rec.match_id);

    const otherUserId = uid === rec.owner_id ? rec.finder_id : rec.owner_id;
    await createNotification({
      user_id: otherUserId,
      type: 'recovery_update',
      title: 'Recovery Handoff Updated',
      body: `Handoff location updated to "${parsed.handoff_location}".`,
      link_path: `/recoveries`,
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

recoveriesRouter.post('/:id/confirm-handover', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const { data: rec } = await supabase
      .from('recovery_records')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (!rec) throw new HttpError(404, 'NOT_FOUND', 'Recovery record not found.');
    if (rec.finder_id !== req.user!.id && req.user!.role !== 'admin') {
      throw new HttpError(403, 'FORBIDDEN', 'Only the finder or an admin can confirm handover.');
    }

    const now = new Date().toISOString();
    const bothConfirmed = Boolean(rec.owner_confirmed_at);
    const nextStatus = bothConfirmed ? 'completed' : 'finder_confirmed';

    const { data: updated } = await supabase
      .from('recovery_records')
      .update({
        finder_confirmed_at: now,
        status: nextStatus,
      })
      .eq('id', rec.id)
      .select('*')
      .single();

    if (bothConfirmed) {
      await markReportsAndMatchRecovered(rec.match_id, rec.lost_report_id, rec.found_report_id, rec.owner_id, rec.finder_id);
    } else {
      await createNotification({
        user_id: rec.owner_id,
        type: 'recovery_update',
        title: 'Finder Confirmed Handover',
        body: 'The finder has confirmed handing over the item. Please confirm receipt once you have it.',
        link_path: '/recoveries',
      });
    }

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

recoveriesRouter.post('/:id/confirm-receipt', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const { data: rec } = await supabase
      .from('recovery_records')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (!rec) throw new HttpError(404, 'NOT_FOUND', 'Recovery record not found.');
    if (rec.owner_id !== req.user!.id && req.user!.role !== 'admin') {
      throw new HttpError(403, 'FORBIDDEN', 'Only the item owner or an admin can confirm receipt.');
    }

    const now = new Date().toISOString();
    const bothConfirmed = Boolean(rec.finder_confirmed_at);
    const nextStatus = bothConfirmed ? 'completed' : 'owner_confirmed';

    const { data: updated } = await supabase
      .from('recovery_records')
      .update({
        owner_confirmed_at: now,
        status: nextStatus,
      })
      .eq('id', rec.id)
      .select('*')
      .single();

    if (bothConfirmed) {
      await markReportsAndMatchRecovered(rec.match_id, rec.lost_report_id, rec.found_report_id, rec.owner_id, rec.finder_id);
    } else {
      await createNotification({
        user_id: rec.finder_id,
        type: 'recovery_update',
        title: 'Owner Confirmed Receipt',
        body: 'The owner confirmed receipt. Please confirm handover to complete the recovery.',
        link_path: '/recoveries',
      });
    }

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

async function markReportsAndMatchRecovered(
  matchId: string,
  lostId: string,
  foundId: string,
  ownerId: string,
  finderId: string
): Promise<void> {
  const supabase = getServiceSupabase();
  await Promise.all([
    supabase.from('matches').update({ status: 'recovered' }).eq('id', matchId),
    supabase.from('lost_reports').update({ status: 'recovered' }).eq('id', lostId),
    supabase.from('found_reports').update({ status: 'recovered' }).eq('id', foundId),
    createNotification({
      user_id: ownerId,
      type: 'item_recovered',
      title: 'Item Successfully Recovered',
      body: 'Both parties confirmed recovery. This case is now complete!',
      link_path: '/recoveries',
    }),
    createNotification({
      user_id: finderId,
      type: 'item_recovered',
      title: 'Recovery Completed',
      body: 'Thank you for helping return a lost item safely through TRACE AI!',
      link_path: '/recoveries',
    }),
  ]);
}
