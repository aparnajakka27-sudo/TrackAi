import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { verificationLimiter } from '../middleware/rateLimit.js';
import { getServiceSupabase } from '../lib/supabase.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  requestVerificationSchema,
  submitVerificationSchema,
} from '../validation/schemas.js';
import {
  createOrGetVerificationRequest,
  evaluateVerificationAnswers,
  provisionApprovedRecoveryAndChat,
} from '../services/verificationService.js';
import { createNotification, logAdminAudit } from '../services/notificationService.js';

export const verificationsRouter = Router();

verificationsRouter.get('/my', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const uid = req.user!.id;

    const { data, error } = await supabase
      .from('verification_requests')
      .select('*, found_reports(id, title, category, found_location, user_id), lost_reports(id, title, user_id)')
      .order('updated_at', { ascending: false });

    if (error) {
      throw new HttpError(500, 'FETCH_VERIFICATIONS_FAILED', 'Could not load verifications.');
    }

    const mine = (data ?? []).filter(
      (v) =>
        v.claimant_id === uid ||
        v.found_reports?.user_id === uid ||
        req.user!.role === 'admin'
    );

    res.json({ success: true, data: mine });
  } catch (err) {
    next(err);
  }
});

verificationsRouter.post(
  '/request',
  requireAuth,
  verificationLimiter,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { match_id } = requestVerificationSchema.parse(req.body);
      const verification = await createOrGetVerificationRequest(match_id, req.user!.id);
      res.status(201).json({ success: true, data: verification });
    } catch (err) {
      next(err);
    }
  }
);

verificationsRouter.get('/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const { data: vr, error } = await supabase
      .from('verification_requests')
      .select('*, found_reports(id, title, category, found_location, custody_status, user_id), lost_reports(id, title, user_id)')
      .eq('id', req.params.id)
      .single();

    if (error || !vr) {
      throw new HttpError(404, 'NOT_FOUND', 'Verification request not found.');
    }

    const uid = req.user!.id;
    const isAllowed =
      vr.claimant_id === uid ||
      vr.found_reports?.user_id === uid ||
      req.user!.role === 'admin';

    if (!isAllowed) {
      throw new HttpError(403, 'FORBIDDEN', 'Not authorized to view this verification request.');
    }

    // NEVER select expected_answer here! Only question_prompt & hint from verification_questions.
    const [{ data: questions }, { data: attempts }] = await Promise.all([
      supabase
        .from('verification_questions')
        .select('id, verification_request_id, private_attribute_id, question_prompt, hint, sort_order')
        .eq('verification_request_id', vr.id)
        .order('sort_order', { ascending: true }),
      supabase
        .from('verification_attempts')
        .select('id, verification_request_id, attempt_number, submitted_answers, match_ratio, outcome, notes, created_at')
        .eq('verification_request_id', vr.id)
        .order('attempt_number', { ascending: true }),
    ]);

    res.json({
      success: true,
      data: {
        ...vr,
        questions: questions ?? [],
        attempts: attempts ?? [],
      },
    });
  } catch (err) {
    next(err);
  }
});

verificationsRouter.post(
  '/:id/submit',
  requireAuth,
  verificationLimiter,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { answers } = submitVerificationSchema.parse(req.body);
      const supabase = getServiceSupabase();

      const { data: vr, error } = await supabase
        .from('verification_requests')
        .select('*, found_reports(id, title, user_id)')
        .eq('id', req.params.id)
        .single();

      if (error || !vr) {
        throw new HttpError(404, 'NOT_FOUND', 'Verification request not found.');
      }

      if (vr.claimant_id !== req.user!.id) {
        throw new HttpError(403, 'FORBIDDEN', 'Only the claimant can submit verification answers.');
      }

      if (vr.status === 'approved') {
        throw new HttpError(400, 'ALREADY_APPROVED', 'This ownership claim has already been approved.');
      }
      if (vr.status === 'locked' || vr.attempt_count >= vr.max_attempts) {
        throw new HttpError(
          429,
          'VERIFICATION_LOCKED',
          'Maximum verification attempts reached. An administrator must review this case.'
        );
      }

      const { data: questions } = await supabase
        .from('verification_questions')
        .select('id, private_attribute_id')
        .eq('verification_request_id', vr.id)
        .order('sort_order', { ascending: true });

      const attrIds = (questions ?? []).map((q) => q.private_attribute_id);
      const { data: privateAttrs } =
        attrIds.length > 0
          ? await supabase
              .from('private_item_attributes')
              .select('id, expected_answer')
              .in('id', attrIds)
          : { data: [] };

      const evaluation = evaluateVerificationAnswers(
        questions ?? [],
        privateAttrs ?? [],
        answers
      );

      const nextAttemptNumber = vr.attempt_count + 1;
      const exhausted =
        evaluation.outcome !== 'approved' && nextAttemptNumber >= vr.max_attempts;

      const finalStatus =
        evaluation.outcome === 'approved'
          ? 'approved'
          : exhausted
            ? 'escalated'
            : evaluation.outcome;

      const attemptOutcome = exhausted && evaluation.outcome === 'rejected'
        ? 'locked'
        : evaluation.outcome;

      await supabase.from('verification_attempts').insert({
        verification_request_id: vr.id,
        attempt_number: nextAttemptNumber,
        submitted_answers: answers,
        match_ratio: evaluation.matchRatio,
        outcome: attemptOutcome,
        notes: exhausted
          ? `${evaluation.notes} Maximum attempts reached; escalated for administrator review.`
          : evaluation.notes,
      });

      const { data: updatedReq } = await supabase
        .from('verification_requests')
        .update({
          attempt_count: nextAttemptNumber,
          latest_score: evaluation.matchRatio,
          status: finalStatus,
        })
        .eq('id', vr.id)
        .select('*')
        .single();

      if (finalStatus === 'approved' && vr.found_reports) {
        await provisionApprovedRecoveryAndChat({
          verificationRequestId: vr.id,
          matchId: vr.match_id,
          lostReportId: vr.lost_report_id,
          foundReportId: vr.found_report_id,
          claimantId: vr.claimant_id,
          finderId: vr.found_reports.user_id,
        });

        await createNotification({
          user_id: vr.claimant_id,
          type: 'verification_result',
          title: 'Ownership Verified',
          body: `Your ownership verification for "${vr.found_reports.title}" succeeded. You can now coordinate safe recovery.`,
          link_path: `/matches/${vr.match_id}`,
        });
        await createNotification({
          user_id: vr.found_reports.user_id,
          type: 'verification_result',
          title: 'Claimant Verified',
          body: `Claimant ownership for "${vr.found_reports.title}" was verified. Please coordinate handoff.`,
          link_path: `/matches/${vr.match_id}`,
        });
      } else if (finalStatus === 'escalated') {
        await supabase
          .from('matches')
          .update({ status: 'under_review' })
          .eq('id', vr.match_id);

        await createNotification({
          user_id: vr.claimant_id,
          type: 'verification_result',
          title: 'Verification Escalated to Admin',
          body: 'Your responses require human administrator review. You will be notified once reviewed.',
          link_path: `/verification/${vr.id}`,
        });
      } else {
        await createNotification({
          user_id: vr.claimant_id,
          type: 'verification_result',
          title: 'Verification Attempt Unsuccessful',
          body: `Attempt ${nextAttemptNumber} of ${vr.max_attempts} did not match private attributes.`,
          link_path: `/verification/${vr.id}`,
        });
      }

      await logAdminAudit({
        actor_id: req.user!.id,
        action: 'verification_attempt_submitted',
        target_type: 'verification_request',
        target_id: vr.id,
        metadata: {
          attempt_number: nextAttemptNumber,
          outcome: finalStatus,
        },
      });

      // Safe response: NEVER leak expected answers or exact mismatch breakdown
      res.json({
        success: true,
        data: {
          verification: updatedReq,
          outcome: finalStatus,
          attemptsRemaining: Math.max(0, vr.max_attempts - nextAttemptNumber),
          message:
            finalStatus === 'approved'
              ? 'Ownership verified! Safe messaging and recovery coordination are now unlocked.'
              : finalStatus === 'escalated'
                ? 'Your answers have been escalated to a TRACE AI administrator for manual review.'
                : 'Provided details did not sufficiently match the private verification attributes. Please double-check and try again.',
        },
      });
    } catch (err) {
      next(err);
    }
  }
);
