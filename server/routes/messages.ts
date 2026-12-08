import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getServiceSupabase } from '../lib/supabase.js';
import { HttpError } from '../middleware/errorHandler.js';
import { createUserReportSchema, sendMessageSchema } from '../validation/schemas.js';
import { createNotification } from '../services/notificationService.js';

export const messagesRouter = Router();

messagesRouter.get('/conversations', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const uid = req.user!.id;

    let query = supabase
      .from('conversations')
      .select('*, matches(id, status, lost_reports(title), found_reports(title))')
      .order('updated_at', { ascending: false });

    if (req.user!.role !== 'admin') {
      query = query.or(`participant_a.eq.${uid},participant_b.eq.${uid}`);
    }

    const { data, error } = await query;
    if (error) {
      throw new HttpError(500, 'FETCH_CONVERSATIONS_FAILED', 'Could not load conversations.');
    }

    res.json({ success: true, data: data ?? [] });
  } catch (err) {
    next(err);
  }
});

messagesRouter.get(
  '/conversations/:id/messages',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const supabase = getServiceSupabase();
      const { data: conv } = await supabase
        .from('conversations')
        .select('*')
        .eq('id', req.params.id)
        .single();

      if (!conv) throw new HttpError(404, 'NOT_FOUND', 'Conversation not found.');
      const uid = req.user!.id;
      if (
        conv.participant_a !== uid &&
        conv.participant_b !== uid &&
        req.user!.role !== 'admin'
      ) {
        throw new HttpError(403, 'FORBIDDEN', 'Not authorized to view this conversation.');
      }

      const { data: messages } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', conv.id)
        .order('created_at', { ascending: true });

      res.json({
        success: true,
        data: {
          conversation: conv,
          messages: messages ?? [],
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

messagesRouter.post(
  '/conversations/:id/messages',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { body } = sendMessageSchema.parse(req.body);
      const supabase = getServiceSupabase();

      const { data: conv } = await supabase
        .from('conversations')
        .select('*')
        .eq('id', req.params.id)
        .single();

      if (!conv) throw new HttpError(404, 'NOT_FOUND', 'Conversation not found.');

      const uid = req.user!.id;
      if (conv.participant_a !== uid && conv.participant_b !== uid) {
        throw new HttpError(403, 'FORBIDDEN', 'Only conversation participants can send messages.');
      }
      if (conv.is_blocked) {
        throw new HttpError(403, 'CONVERSATION_BLOCKED', 'This conversation has been blocked.');
      }

      const { data: created, error } = await supabase
        .from('messages')
        .insert({
          conversation_id: conv.id,
          sender_id: uid,
          body,
        })
        .select('*')
        .single();

      if (error || !created) {
        throw new HttpError(500, 'SEND_MESSAGE_FAILED', 'Could not send message.');
      }

      await supabase
        .from('conversations')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', conv.id);

      const recipientId = uid === conv.participant_a ? conv.participant_b : conv.participant_a;
      await createNotification({
        user_id: recipientId,
        type: 'new_message',
        title: 'New Safe Message',
        body: 'You received a new message regarding an active recovery.',
        link_path: `/messages/${conv.id}`,
      });

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

messagesRouter.post(
  '/conversations/:id/block',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const supabase = getServiceSupabase();
      const { data: conv } = await supabase
        .from('conversations')
        .select('*')
        .eq('id', req.params.id)
        .single();

      if (!conv) throw new HttpError(404, 'NOT_FOUND', 'Conversation not found.');
      const uid = req.user!.id;
      if (
        conv.participant_a !== uid &&
        conv.participant_b !== uid &&
        req.user!.role !== 'admin'
      ) {
        throw new HttpError(403, 'FORBIDDEN', 'Not authorized to block this conversation.');
      }

      const { data: updated } = await supabase
        .from('conversations')
        .update({
          is_blocked: true,
          blocked_by: uid,
        })
        .eq('id', conv.id)
        .select('*')
        .single();

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

messagesRouter.post('/user-reports', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = createUserReportSchema.parse(req.body);
    const supabase = getServiceSupabase();

    const { data, error } = await supabase
      .from('user_reports')
      .insert({
        reporter_id: req.user!.id,
        target_type: parsed.target_type,
        target_id: parsed.target_id,
        reason: parsed.reason,
        details: parsed.details ?? null,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new HttpError(500, 'REPORT_CREATE_FAILED', 'Could not submit report.');
    }

    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});
