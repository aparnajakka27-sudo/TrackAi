import type { NextFunction, Request, Response } from 'express';
import { getServiceSupabase } from '../lib/supabase.js';
import { HttpError } from './errorHandler.js';
import type { Profile } from '../../shared/types.js';

export interface AuthenticatedRequest extends Request {
  user?: Profile;
  accessToken?: string;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice(7).trim();
  return token || null;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Authentication token is required.');
    }

    const supabase = getServiceSupabase();
    const { data: userData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !userData.user) {
      throw new HttpError(401, 'INVALID_TOKEN', 'Invalid or expired authentication session.');
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userData.user.id)
      .single();

    if (profileError || !profile) {
      // Ensure profile exists if user was created before trigger or via invite
      const fallbackInsert = await supabase
        .from('profiles')
        .upsert(
          {
            id: userData.user.id,
            email: userData.user.email || '',
            full_name:
              (userData.user.user_metadata?.full_name as string | undefined) || '',
            role: 'user',
          },
          { onConflict: 'id' }
        )
        .select('*')
        .single();

      if (fallbackInsert.error || !fallbackInsert.data) {
        throw new HttpError(403, 'PROFILE_NOT_FOUND', 'User profile could not be resolved.');
      }
      req.user = fallbackInsert.data as Profile;
    } else {
      req.user = profile as Profile;
    }

    if (req.user.is_suspended) {
      throw new HttpError(403, 'ACCOUNT_SUSPENDED', 'Your account has been suspended.');
    }

    req.accessToken = token;
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    return next();
  }
  try {
    const supabase = getServiceSupabase();
    const { data: userData } = await supabase.auth.getUser(token);
    if (userData.user) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userData.user.id)
        .single();
      if (profile && !profile.is_suspended) {
        req.user = profile as Profile;
        req.accessToken = token;
      }
    }
  } catch {
    // Ignore optional auth failures
  }
  next();
}

export function requireAdmin(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    return next(new HttpError(401, 'UNAUTHORIZED', 'Authentication required.'));
  }
  if (req.user.role !== 'admin') {
    return next(new HttpError(403, 'FORBIDDEN', 'Administrator privileges are required.'));
  }
  next();
}
