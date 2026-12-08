import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getServiceSupabase } from '../lib/supabase.js';
import { updateProfileSchema } from '../validation/schemas.js';
import { HttpError } from '../middleware/errorHandler.js';

export const authRouter = Router();

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({
    success: true,
    data: req.user,
  });
});

authRouter.patch('/profile', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = updateProfileSchema.parse(req.body);
    const supabase = getServiceSupabase();

    const { data, error } = await supabase
      .from('profiles')
      .update(parsed)
      .eq('id', req.user!.id)
      .select('*')
      .single();

    if (error || !data) {
      throw new HttpError(500, 'PROFILE_UPDATE_FAILED', 'Could not update profile.');
    }

    res.json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
});
