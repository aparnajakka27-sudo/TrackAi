import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { aiMatchingLimiter } from '../middleware/rateLimit.js';
import { getServiceSupabase } from '../lib/supabase.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  evaluatePairWithAI,
  runMatchingForReport,
} from '../services/matchingEngine.js';
import {
  getApprovedFoundReportIdsForUser,
  isAuthorizedForFoundImages,
  isAuthorizedForLostImages,
  signImagesIfAuthorized,
} from '../services/imageAccessService.js';
import { updateMatchStatusSchema } from '../validation/schemas.js';
import { createNotification } from '../services/notificationService.js';
import type { FoundReport, ItemImage, LostReport } from '../../shared/types.js';

export const matchesRouter = Router();

const manualMatchSchema = z.object({
  lost_report_id: z.string().uuid(),
  found_report_id: z.string().uuid(),
});

matchesRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const uid = req.user!.id;

    let query = supabase
      .from('matches')
      .select('*, lost_reports(*), found_reports(*)')
      .order('confidence_score', { ascending: false });

    const { data, error } = await query;
    if (error) {
      throw new HttpError(500, 'FETCH_MATCHES_FAILED', 'Failed to fetch matches.');
    }

    const visible = (data ?? []).filter((m) => {
      if (req.user!.role === 'admin') return true;
      return (
        m.lost_reports?.user_id === uid || m.found_reports?.user_id === uid
      );
    });

    // Attach public images for each report without exposing private_item_attributes
    const formatted = visible.map((m) => ({
      id: m.id,
      lost_report_id: m.lost_report_id,
      found_report_id: m.found_report_id,
      confidence_score: m.confidence_score,
      deterministic_score: m.deterministic_score,
      ai_score: m.ai_score,
      scoring_mode: m.scoring_mode,
      model_used: m.model_used,
      explanation: m.explanation,
      status: m.status,
      created_at: m.created_at,
      updated_at: m.updated_at,
      lost_report: m.lost_reports,
      found_report: m.found_reports,
    }));

    res.json({ success: true, data: formatted });
  } catch (err) {
    next(err);
  }
});

matchesRouter.get('/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const { data: m, error } = await supabase
      .from('matches')
      .select('*, lost_reports(*), found_reports(*)')
      .eq('id', req.params.id)
      .single();

    if (error || !m) {
      throw new HttpError(404, 'MATCH_NOT_FOUND', 'Match not found.');
    }

    const uid = req.user!.id;
    const isParticipant =
      m.lost_reports?.user_id === uid ||
      m.found_reports?.user_id === uid ||
      req.user!.role === 'admin';

    if (!isParticipant) {
      throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this match investigation.');
    }

    const approvedFoundIds = await getApprovedFoundReportIdsForUser(uid);
    const canSeeLostImages = m.lost_reports
      ? isAuthorizedForLostImages(req.user, m.lost_reports.user_id, isParticipant)
      : false;
    const canSeeFoundImages = m.found_reports
      ? isAuthorizedForFoundImages(
          req.user,
          m.found_reports.user_id,
          m.found_report_id,
          approvedFoundIds
        )
      : false;

    const [{ data: lostImgs }, { data: foundImgs }, { data: verification }] =
      await Promise.all([
        canSeeLostImages
          ? supabase
              .from('item_images')
              .select('*')
              .eq('report_type', 'lost')
              .eq('report_id', m.lost_report_id)
          : Promise.resolve({ data: [] as ItemImage[] }),
        canSeeFoundImages
          ? supabase
              .from('item_images')
              .select('*')
              .eq('report_type', 'found')
              .eq('report_id', m.found_report_id)
          : Promise.resolve({ data: [] as ItemImage[] }),
        supabase
          .from('verification_requests')
          .select('id, status, attempt_count, max_attempts, latest_score, reviewer_notes, updated_at')
          .eq('match_id', m.id)
          .maybeSingle(),
      ]);

    const signedLostImgs = await signImagesIfAuthorized(
      (lostImgs ?? []) as ItemImage[],
      canSeeLostImages,
      300
    );
    const signedFoundImgs = await signImagesIfAuthorized(
      (foundImgs ?? []) as ItemImage[],
      canSeeFoundImages,
      300
    );

    res.json({
      success: true,
      data: {
        id: m.id,
        lost_report_id: m.lost_report_id,
        found_report_id: m.found_report_id,
        confidence_score: m.confidence_score,
        deterministic_score: m.deterministic_score,
        ai_score: m.ai_score,
        scoring_mode: m.scoring_mode,
        model_used: m.model_used,
        explanation: m.explanation,
        status: m.status,
        created_at: m.created_at,
        updated_at: m.updated_at,
        lost_report: m.lost_reports ? { ...m.lost_reports, images: signedLostImgs } : null,
        found_report: m.found_reports ? { ...m.found_reports, images: signedFoundImgs } : null,
        verification_summary: verification ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Allows a user in Explorer to flag/evaluate a potential match between one of their own lost reports and a found report (or vice versa).
 */
matchesRouter.post(
  '/evaluate-pair',
  requireAuth,
  aiMatchingLimiter,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { lost_report_id, found_report_id } = manualMatchSchema.parse(req.body);
      const supabase = getServiceSupabase();

      const [{ data: lost }, { data: found }] = await Promise.all([
        supabase.from('lost_reports').select('*').eq('id', lost_report_id).single(),
        supabase.from('found_reports').select('*').eq('id', found_report_id).single(),
      ]);

      if (!lost || !found) {
        throw new HttpError(404, 'REPORT_NOT_FOUND', 'Both lost and found reports must exist.');
      }

      const uid = req.user!.id;
      if (lost.user_id !== uid && found.user_id !== uid && req.user!.role !== 'admin') {
        throw new HttpError(
          403,
          'FORBIDDEN',
          'You must own either the lost report or the found report to initiate a match evaluation.'
        );
      }
      if (lost.user_id === found.user_id) {
        throw new HttpError(400, 'SELF_MATCH_FORBIDDEN', 'Cannot match your own lost report with your own found report.');
      }

      const [{ data: lostImgs }, { data: foundImgs }] = await Promise.all([
        supabase.from('item_images').select('*').eq('report_type', 'lost').eq('report_id', lost.id),
        supabase.from('item_images').select('*').eq('report_type', 'found').eq('report_id', found.id),
      ]);

      const evaluation = await evaluatePairWithAI(
        { ...(lost as LostReport), images: lostImgs ?? [] },
        { ...(found as FoundReport), images: foundImgs ?? [] }
      );

      const { data: upserted, error } = await supabase
        .from('matches')
        .upsert(
          {
            lost_report_id: lost.id,
            found_report_id: found.id,
            confidence_score: evaluation.confidence_score,
            deterministic_score: evaluation.deterministic_score,
            ai_score: evaluation.ai_score,
            scoring_mode: evaluation.scoring_mode,
            model_used: evaluation.model_used,
            explanation: evaluation.explanation,
            status: 'potential_match',
          },
          { onConflict: 'lost_report_id,found_report_id' }
        )
        .select('*')
        .single();

      if (error || !upserted) {
        throw new HttpError(500, 'MATCH_SAVE_FAILED', 'Failed to save match evaluation.');
      }

      const notifyUserId = uid === lost.user_id ? found.user_id : lost.user_id;
      await createNotification({
        user_id: notifyUserId,
        type: 'new_match',
        title: 'Potential Match Flagged',
        body: `A user flagged a potential match for "${found.title}".`,
        link_path: `/matches/${upserted.id}`,
      });

      res.status(201).json({
        success: true,
        data: upserted,
      });
    } catch (err) {
      next(err);
    }
  }
);

matchesRouter.post(
  '/evaluate/:reportType/:reportId',
  requireAuth,
  aiMatchingLimiter,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { reportType, reportId } = req.params;
      if (reportType !== 'lost' && reportType !== 'found') {
        throw new HttpError(400, 'INVALID_TYPE', 'reportType must be lost or found.');
      }

      const supabase = getServiceSupabase();
      const table = reportType === 'lost' ? 'lost_reports' : 'found_reports';
      const { data: report } = await supabase
        .from(table)
        .select('id, user_id')
        .eq('id', reportId)
        .single();

      if (!report) throw new HttpError(404, 'REPORT_NOT_FOUND', 'Report not found.');
      if (report.user_id !== req.user!.id && req.user!.role !== 'admin') {
        throw new HttpError(403, 'FORBIDDEN', 'Not authorized to re-evaluate matches for this report.');
      }

      const matches = await runMatchingForReport(reportType, String(reportId));
      res.json({
        success: true,
        data: matches,
      });
    } catch (err) {
      next(err);
    }
  }
);

matchesRouter.patch('/:id/status', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { status } = updateMatchStatusSchema.parse(req.body);
    const supabase = getServiceSupabase();

    const { data: match } = await supabase
      .from('matches')
      .select('*, lost_reports(user_id), found_reports(user_id)')
      .eq('id', req.params.id)
      .single();

    if (!match) throw new HttpError(404, 'MATCH_NOT_FOUND', 'Match not found.');

    const isParticipant =
      match.lost_reports?.user_id === req.user!.id ||
      match.found_reports?.user_id === req.user!.id ||
      req.user!.role === 'admin';

    if (!isParticipant) {
      throw new HttpError(403, 'FORBIDDEN', 'Not authorized to update match status.');
    }

    // Non-admins cannot self-certify 'verified' or 'recovered'
    if (
      req.user!.role !== 'admin' &&
      ['verified', 'recovered'].includes(status)
    ) {
      throw new HttpError(
        403,
        'VERIFICATION_REQUIRED',
        'Verified or recovered status can only be set through ownership verification or recovery confirmation.'
      );
    }

    const { data: updated, error } = await supabase
      .from('matches')
      .update({ status })
      .eq('id', match.id)
      .select('*')
      .single();

    if (error || !updated) {
      throw new HttpError(500, 'MATCH_UPDATE_FAILED', 'Could not update match status.');
    }

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});
