import { Router } from 'express';
import { z } from 'zod';
import {
  requireAdmin,
  requireAuth,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { getServiceSupabase } from '../lib/supabase.js';
import { HttpError } from '../middleware/errorHandler.js';
import { adminVerificationDecisionSchema } from '../validation/schemas.js';
import { provisionApprovedRecoveryAndChat } from '../services/verificationService.js';
import { createNotification, logAdminAudit } from '../services/notificationService.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

adminRouter.get('/overview', async (_req, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const [
      { count: usersCount },
      { count: lostCount },
      { count: foundCount },
      { count: matchesCount },
      { count: pendingVerificationsCount },
      { count: completedRecoveriesCount },
      { count: openUserReportsCount },
    ] = await Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase.from('lost_reports').select('id', { count: 'exact', head: true }),
      supabase.from('found_reports').select('id', { count: 'exact', head: true }),
      supabase.from('matches').select('id', { count: 'exact', head: true }),
      supabase
        .from('verification_requests')
        .select('id', { count: 'exact', head: true })
        .in('status', ['escalated', 'pending', 'submitted']),
      supabase
        .from('recovery_records')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'completed'),
      supabase
        .from('user_reports')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'open'),
    ]);

    res.json({
      success: true,
      data: {
        usersCount: usersCount ?? 0,
        lostCount: lostCount ?? 0,
        foundCount: foundCount ?? 0,
        matchesCount: matchesCount ?? 0,
        pendingVerificationsCount: pendingVerificationsCount ?? 0,
        completedRecoveriesCount: completedRecoveriesCount ?? 0,
        openUserReportsCount: openUserReportsCount ?? 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/users', async (_req, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw new HttpError(500, 'FETCH_USERS_FAILED', 'Could not load users.');
    res.json({ success: true, data: data ?? [] });
  } catch (err) {
    next(err);
  }
});

const updateUserAdminSchema = z.object({
  role: z.enum(['user', 'admin']).optional(),
  is_suspended: z.boolean().optional(),
});

adminRouter.patch('/users/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = updateUserAdminSchema.parse(req.body);
    const supabase = getServiceSupabase();

    if (req.params.id === req.user!.id && parsed.role === 'user') {
      throw new HttpError(400, 'SELF_DEMOTE_FORBIDDEN', 'Admins cannot demote themselves.');
    }

    const { data, error } = await supabase
      .from('profiles')
      .update(parsed)
      .eq('id', req.params.id)
      .select('*')
      .single();

    if (error || !data) {
      throw new HttpError(404, 'USER_NOT_FOUND', 'User not found.');
    }

    await logAdminAudit({
      actor_id: req.user!.id,
      action: 'admin_updated_user',
      target_type: 'profile',
      target_id: String(req.params.id),
      metadata: parsed,
    });

    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/verifications', async (_req, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('verification_requests')
      .select(
        '*, found_reports(id, title, category, user_id), lost_reports(id, title, user_id), verification_questions(*), verification_attempts(*)'
      )
      .order('updated_at', { ascending: false });

    if (error) {
      throw new HttpError(500, 'FETCH_VERIFICATIONS_FAILED', 'Could not load verification queue.');
    }

    // Also include the private attributes for authorized admin review ONLY
    const foundIds = [...new Set((data ?? []).map((v) => v.found_report_id))];
    const { data: privAttrs } =
      foundIds.length > 0
        ? await supabase
            .from('private_item_attributes')
            .select('*')
            .eq('report_type', 'found')
            .in('report_id', foundIds)
        : { data: [] };

    const attrByFound = new Map<string, unknown[]>();
    for (const a of privAttrs ?? []) {
      const arr = attrByFound.get(a.report_id) ?? [];
      arr.push(a);
      attrByFound.set(a.report_id, arr);
    }

    res.json({
      success: true,
      data: (data ?? []).map((v) => ({
        ...v,
        found_private_attributes: attrByFound.get(v.found_report_id) ?? [],
      })),
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.post(
  '/verifications/:id/decide',
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { decision, reviewer_notes } = adminVerificationDecisionSchema.parse(req.body);
      const supabase = getServiceSupabase();

      const { data: vr } = await supabase
        .from('verification_requests')
        .select('*, found_reports(id, title, user_id)')
        .eq('id', req.params.id)
        .single();

      if (!vr) throw new HttpError(404, 'NOT_FOUND', 'Verification request not found.');

      const { data: updated, error } = await supabase
        .from('verification_requests')
        .update({
          status: decision,
          reviewer_id: req.user!.id,
          reviewer_notes,
        })
        .eq('id', vr.id)
        .select('*')
        .single();

      if (error || !updated) {
        throw new HttpError(500, 'DECISION_FAILED', 'Could not save verification decision.');
      }

      if (decision === 'approved' && vr.found_reports) {
        await provisionApprovedRecoveryAndChat({
          verificationRequestId: vr.id,
          matchId: vr.match_id,
          lostReportId: vr.lost_report_id,
          foundReportId: vr.found_report_id,
          claimantId: vr.claimant_id,
          finderId: vr.found_reports.user_id,
          adminConfirmedBy: req.user!.id,
        });

        await createNotification({
          user_id: vr.claimant_id,
          type: 'verification_result',
          title: 'Admin Approved Ownership Claim',
          body: `An administrator approved your verification for "${vr.found_reports.title}".`,
          link_path: `/matches/${vr.match_id}`,
        });
      } else {
        await supabase
          .from('matches')
          .update({ status: 'rejected' })
          .eq('id', vr.match_id);

        await createNotification({
          user_id: vr.claimant_id,
          type: 'verification_result',
          title: 'Ownership Claim Rejected',
          body: `An administrator rejected the verification claim: ${reviewer_notes}`,
          link_path: `/verification/${vr.id}`,
        });
      }

      await logAdminAudit({
        actor_id: req.user!.id,
        action: `admin_verification_${decision}`,
        target_type: 'verification_request',
        target_id: vr.id,
        metadata: { reviewer_notes },
      });

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get('/duplicates', async (_req, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const [{ data: lost }, { data: found }] = await Promise.all([
      supabase.from('lost_reports').select('id, user_id, title, category, last_seen_location, date_lost, status, created_at'),
      supabase.from('found_reports').select('id, user_id, title, category, found_location, date_found, status, created_at'),
    ]);

    const findGroupDuplicates = <T extends { id: string; user_id: string; title: string; category: string }>(
      rows: T[],
      type: 'lost' | 'found'
    ) => {
      const groups = new Map<string, T[]>();
      for (const r of rows) {
        const key = `${r.user_id}:${r.category}:${r.title.trim().toLowerCase()}`;
        const list = groups.get(key) ?? [];
        list.push(r);
        groups.set(key, list);
      }
      return [...groups.values()]
        .filter((g) => g.length > 1)
        .map((items) => ({ type, items }));
    };

    res.json({
      success: true,
      data: [
        ...findGroupDuplicates(lost ?? [], 'lost'),
        ...findGroupDuplicates(found ?? [], 'found'),
      ],
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/user-reports', async (_req, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('user_reports')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw new HttpError(500, 'FETCH_FAILED', 'Could not load user reports.');
    res.json({ success: true, data: data ?? [] });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/user-reports/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const status = z.enum(['open', 'reviewed', 'resolved', 'dismissed']).parse(req.body.status);
    const supabase = getServiceSupabase();

    const { data, error } = await supabase
      .from('user_reports')
      .update({ status, reviewed_by: req.user!.id })
      .eq('id', req.params.id)
      .select('*')
      .single();

    if (error || !data) throw new HttpError(404, 'NOT_FOUND', 'User report not found.');

    await logAdminAudit({
      actor_id: req.user!.id,
      action: 'admin_updated_user_report',
      target_type: 'user_report',
      target_id: String(req.params.id),
      metadata: { status },
    });

    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/audit-logs', async (_req, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('admin_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) throw new HttpError(500, 'FETCH_FAILED', 'Could not load audit logs.');
    res.json({ success: true, data: data ?? [] });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/matches', async (_req, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('matches')
      .select('*, lost_reports(id, title, category, user_id), found_reports(id, title, category, user_id)')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) throw new HttpError(500, 'FETCH_FAILED', 'Could not load matches.');
    res.json({ success: true, data: data ?? [] });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/reports', async (_req, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const [{ data: lost }, { data: found }] = await Promise.all([
      supabase.from('lost_reports').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('found_reports').select('*').order('created_at', { ascending: false }).limit(100),
    ]);

    res.json({
      success: true,
      data: {
        lost: lost ?? [],
        found: found ?? [],
      },
    });
  } catch (err) {
    next(err);
  }
});
