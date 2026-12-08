import { Router } from 'express';
import {
  optionalAuth,
  requireAuth,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { getServiceSupabase } from '../lib/supabase.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  createFoundReportSchema,
  createLostReportSchema,
  updateFoundReportSchema,
  updateLostReportSchema,
} from '../validation/schemas.js';
import { runMatchingForReport } from '../services/matchingEngine.js';
import {
  getApprovedFoundReportIdsForUser,
  isAuthorizedForFoundImages,
  isAuthorizedForLostImages,
  signImagesIfAuthorized,
} from '../services/imageAccessService.js';
import type { ItemImage } from '../../shared/types.js';

export const reportsRouter = Router();

async function fetchAuthorizedImagesMap(
  reportType: 'lost' | 'found',
  authorizedReportIds: string[]
): Promise<Map<string, ItemImage[]>> {
  const map = new Map<string, ItemImage[]>();
  if (authorizedReportIds.length === 0) return map;
  const supabase = getServiceSupabase();
  const { data } = await supabase
    .from('item_images')
    .select('*')
    .eq('report_type', reportType)
    .in('report_id', authorizedReportIds)
    .order('is_primary', { ascending: false });

  const rawImages = (data ?? []) as ItemImage[];
  const signed = await signImagesIfAuthorized(rawImages, true, 300);

  for (const img of signed) {
    const list = map.get(img.report_id) ?? [];
    list.push(img);
    map.set(img.report_id, list);
  }
  return map;
}

/**
 * Dashboard summary powered strictly by real database records for the authenticated user.
 */
reportsRouter.get('/dashboard-summary', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const uid = req.user!.id;

    const [
      { data: myLost },
      { data: myFound },
      { data: notifications },
      { data: verifications },
      { data: recoveries },
    ] = await Promise.all([
      supabase.from('lost_reports').select('id, title, status, created_at, category, last_seen_location').eq('user_id', uid).order('created_at', { ascending: false }),
      supabase.from('found_reports').select('id, title, status, created_at, category, found_location').eq('user_id', uid).order('created_at', { ascending: false }),
      supabase.from('notifications').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(8),
      supabase.from('verification_requests').select('id, status, match_id, created_at').eq('claimant_id', uid).order('created_at', { ascending: false }),
      supabase.from('recovery_records').select('id, status, created_at').or(`owner_id.eq.${uid},finder_id.eq.${uid}`),
    ]);

    const lostIds = (myLost ?? []).map((r) => r.id);
    const foundIds = (myFound ?? []).map((r) => r.id);

    let matchesCount = 0;
    let recentMatches: unknown[] = [];

    if (lostIds.length > 0 || foundIds.length > 0) {
      const filters: string[] = [];
      if (lostIds.length > 0) filters.push(`lost_report_id.in.(${lostIds.join(',')})`);
      if (foundIds.length > 0) filters.push(`found_report_id.in.(${foundIds.join(',')})`);

      const { data: matchRows } = await supabase
        .from('matches')
        .select('id, confidence_score, status, created_at, lost_report_id, found_report_id')
        .or(filters.join(','))
        .neq('status', 'rejected')
        .order('created_at', { ascending: false });

      matchesCount = matchRows?.length ?? 0;
      recentMatches = (matchRows ?? []).slice(0, 5);
    }

    const pendingVerifications = (verifications ?? []).filter((v) =>
      ['pending', 'submitted', 'escalated'].includes(v.status)
    ).length;

    const recoveredItems = (recoveries ?? []).filter((r) => r.status === 'completed').length;

    res.json({
      success: true,
      data: {
        stats: {
          totalLostReports: myLost?.length ?? 0,
          totalFoundReports: myFound?.length ?? 0,
          potentialMatches: matchesCount,
          pendingVerifications,
          recoveredItems,
        },
        recentLost: (myLost ?? []).slice(0, 5),
        recentFound: (myFound ?? []).slice(0, 5),
        recentMatches,
        recentNotifications: notifications ?? [],
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Explorer search & filtering (public fields only — NEVER exposes private_item_attributes).
 */
reportsRouter.get('/explorer', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const type = (req.query.type as string) || 'all';
    const q = ((req.query.q as string) || '').trim().toLowerCase();
    const category = ((req.query.category as string) || '').trim();
    const location = ((req.query.location as string) || '').trim().toLowerCase();
    const dateFrom = ((req.query.dateFrom as string) || '').trim();
    const dateTo = ((req.query.dateTo as string) || '').trim();

    const results: Array<Record<string, unknown>> = [];

    if (type === 'all' || type === 'lost') {
      let query = supabase
        .from('lost_reports')
        .select(
          'id, user_id, title, category, description, brand, color, distinctive_features, last_seen_location, date_lost, approximate_time, preferred_contact_method, status, created_at, updated_at'
        )
        .neq('status', 'closed')
        .order('created_at', { ascending: false })
        .limit(60);

      if (category && category !== 'all') query = query.eq('category', category);
      if (dateFrom) query = query.gte('date_lost', dateFrom);
      if (dateTo) query = query.lte('date_lost', dateTo);

      const { data: lostRows, error } = await query;
      if (error) {
        if (error.code === 'PGRST205' || error.message?.includes('schema cache')) {
          throw new HttpError(
            503,
            'DATABASE_SCHEMA_NOT_APPLIED',
            'Database schema is not initialized yet. Execute Supabase migrations 0001, 0002, and 0003.'
          );
        }
        throw new HttpError(500, 'QUERY_FAILED', 'Failed to search lost reports.');
      }

      const filteredLost = (lostRows ?? []).filter((row) => {
        if (q) {
          const hay = `${row.title} ${row.description} ${row.brand ?? ''} ${row.color} ${row.distinctive_features ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (location && !row.last_seen_location.toLowerCase().includes(location)) {
          return false;
        }
        return true;
      });

      const authorizedLostIds = filteredLost
        .filter((r) => isAuthorizedForLostImages(req.user, r.user_id))
        .map((r) => r.id);

      const imgMap = await fetchAuthorizedImagesMap('lost', authorizedLostIds);
      for (const row of filteredLost) {
        results.push({
          ...row,
          report_type: 'lost',
          images: imgMap.get(row.id) ?? [],
        });
      }
    }

    if (type === 'all' || type === 'found') {
      let query = supabase
        .from('found_reports')
        .select(
          'id, user_id, title, category, public_description, color, appearance_notes, found_location, date_found, approximate_time, custody_status, safe_contact_preference, status, created_at, updated_at'
        )
        .neq('status', 'closed')
        .order('created_at', { ascending: false })
        .limit(60);

      if (category && category !== 'all') query = query.eq('category', category);
      if (dateFrom) query = query.gte('date_found', dateFrom);
      if (dateTo) query = query.lte('date_found', dateTo);

      const { data: foundRows, error } = await query;
      if (error) {
        if (error.code === 'PGRST205' || error.message?.includes('schema cache')) {
          throw new HttpError(
            503,
            'DATABASE_SCHEMA_NOT_APPLIED',
            'Database schema is not initialized yet. Execute Supabase migrations 0001, 0002, and 0003.'
          );
        }
        throw new HttpError(500, 'QUERY_FAILED', 'Failed to search found reports.');
      }

      const filteredFound = (foundRows ?? []).filter((row) => {
        if (q) {
          const hay = `${row.title} ${row.public_description} ${row.color} ${row.appearance_notes ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (location && !row.found_location.toLowerCase().includes(location)) {
          return false;
        }
        return true;
      });

      const approvedFoundIds = await getApprovedFoundReportIdsForUser(req.user?.id);
      const authorizedFoundIds = filteredFound
        .filter((r) => isAuthorizedForFoundImages(req.user, r.user_id, r.id, approvedFoundIds))
        .map((r) => r.id);

      const imgMap = await fetchAuthorizedImagesMap('found', authorizedFoundIds);
      for (const row of filteredFound) {
        results.push({
          ...row,
          report_type: 'found',
          images: imgMap.get(row.id) ?? [],
        });
      }
    }

    results.sort(
      (a, b) =>
        new Date(String(b.created_at)).getTime() -
        new Date(String(a.created_at)).getTime()
    );

    res.json({
      success: true,
      data: results,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// LOST REPORTS CRUD
// ============================================================================

reportsRouter.get('/lost', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const mineOnly = req.query.mine === 'true';

    let query = supabase
      .from('lost_reports')
      .select('*')
      .order('created_at', { ascending: false });

    if (mineOnly) {
      query = query.eq('user_id', req.user!.id);
    }

    const { data, error } = await query;
    if (error) throw new HttpError(500, 'FETCH_LOST_FAILED', 'Failed to fetch lost reports.');

    const authorizedLostIds = (data ?? [])
      .filter((r) => isAuthorizedForLostImages(req.user, r.user_id))
      .map((r) => r.id);
    const imgMap = await fetchAuthorizedImagesMap('lost', authorizedLostIds);

    res.json({
      success: true,
      data: (data ?? []).map((r) => ({ ...r, images: imgMap.get(r.id) ?? [] })),
    });
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/lost/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const { data: report, error } = await supabase
      .from('lost_reports')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (error || !report) {
      throw new HttpError(404, 'NOT_FOUND', 'Lost report not found.');
    }

    const isOwnerOrAdmin =
      report.user_id === req.user!.id || req.user!.role === 'admin';
    const imgMap = isAuthorizedForLostImages(req.user, report.user_id)
      ? await fetchAuthorizedImagesMap('lost', [report.id])
      : new Map<string, ItemImage[]>();

    let privateAttributes: unknown[] | undefined;
    if (isOwnerOrAdmin) {
      const { data: attrs } = await supabase
        .from('private_item_attributes')
        .select('*')
        .eq('report_type', 'lost')
        .eq('report_id', report.id);
      privateAttributes = attrs ?? [];
    }

    res.json({
      success: true,
      data: {
        ...report,
        images: imgMap.get(report.id) ?? [],
        ...(isOwnerOrAdmin ? { private_attributes: privateAttributes } : {}),
      },
    });
  } catch (err) {
    next(err);
  }
});

reportsRouter.post('/lost', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = createLostReportSchema.parse(req.body);
    const supabase = getServiceSupabase();

    const { private_attributes, ...reportFields } = parsed;

    const { data: created, error } = await supabase
      .from('lost_reports')
      .insert({
        ...reportFields,
        user_id: req.user!.id,
      })
      .select('*')
      .single();

    if (error || !created) {
      throw new HttpError(500, 'CREATE_LOST_FAILED', 'Failed to create lost report.');
    }

    if (private_attributes.length > 0) {
      await supabase.from('private_item_attributes').insert(
        private_attributes.map((attr) => ({
          report_type: 'lost',
          report_id: created.id,
          owner_id: req.user!.id,
          attribute_key: attr.attribute_key,
          question_prompt: attr.question_prompt,
          expected_answer: attr.expected_answer,
          hint: attr.hint ?? null,
        }))
      );
    }

    // Trigger AI + deterministic matching against active found reports
    const matches = await runMatchingForReport('lost', created.id).catch(() => []);

    res.status(201).json({
      success: true,
      data: {
        report: created,
        matchesFound: matches.length,
      },
    });
  } catch (err) {
    next(err);
  }
});

reportsRouter.patch('/lost/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = updateLostReportSchema.parse(req.body);
    const supabase = getServiceSupabase();

    const { data: existing } = await supabase
      .from('lost_reports')
      .select('id, user_id')
      .eq('id', req.params.id)
      .single();

    if (!existing) throw new HttpError(404, 'NOT_FOUND', 'Lost report not found.');
    if (existing.user_id !== req.user!.id && req.user!.role !== 'admin') {
      throw new HttpError(403, 'FORBIDDEN', 'You can only edit your own lost reports.');
    }

    const { private_attributes, ...updates } = parsed;

    const { data: updated, error } = await supabase
      .from('lost_reports')
      .update(updates)
      .eq('id', existing.id)
      .select('*')
      .single();

    if (error || !updated) {
      throw new HttpError(500, 'UPDATE_LOST_FAILED', 'Failed to update lost report.');
    }

    if (private_attributes) {
      await supabase
        .from('private_item_attributes')
        .delete()
        .eq('report_type', 'lost')
        .eq('report_id', existing.id);

      if (private_attributes.length > 0) {
        await supabase.from('private_item_attributes').insert(
          private_attributes.map((attr) => ({
            report_type: 'lost',
            report_id: existing.id,
            owner_id: existing.user_id,
            attribute_key: attr.attribute_key,
            question_prompt: attr.question_prompt,
            expected_answer: attr.expected_answer,
            hint: attr.hint ?? null,
          }))
        );
      }
    }

    await runMatchingForReport('lost', existing.id).catch(() => []);

    res.json({
      success: true,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
});

reportsRouter.delete('/lost/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const { data: existing } = await supabase
      .from('lost_reports')
      .select('id, user_id')
      .eq('id', req.params.id)
      .single();

    if (!existing) throw new HttpError(404, 'NOT_FOUND', 'Lost report not found.');
    if (existing.user_id !== req.user!.id && req.user!.role !== 'admin') {
      throw new HttpError(403, 'FORBIDDEN', 'You can only delete your own lost reports.');
    }

    await supabase
      .from('private_item_attributes')
      .delete()
      .eq('report_type', 'lost')
      .eq('report_id', existing.id);

    const { error } = await supabase.from('lost_reports').delete().eq('id', existing.id);
    if (error) throw new HttpError(500, 'DELETE_FAILED', 'Failed to delete lost report.');

    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// FOUND REPORTS CRUD (strictly separates public fields from private attributes)
// ============================================================================

reportsRouter.get('/found', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const mineOnly = req.query.mine === 'true';

    let query = supabase
      .from('found_reports')
      .select('*')
      .order('created_at', { ascending: false });

    if (mineOnly) {
      query = query.eq('user_id', req.user!.id);
    }

    const { data, error } = await query;
    if (error) throw new HttpError(500, 'FETCH_FOUND_FAILED', 'Failed to fetch found reports.');

    const approvedFoundIds = await getApprovedFoundReportIdsForUser(req.user!.id);
    const authorizedIds = (data ?? [])
      .filter((r) => isAuthorizedForFoundImages(req.user, r.user_id, r.id, approvedFoundIds))
      .map((r) => r.id);

    const imgMap = await fetchAuthorizedImagesMap('found', authorizedIds);

    res.json({
      success: true,
      data: (data ?? []).map((r) => ({ ...r, images: imgMap.get(r.id) ?? [] })),
    });
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/found/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const { data: report, error } = await supabase
      .from('found_reports')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (error || !report) {
      throw new HttpError(404, 'NOT_FOUND', 'Found report not found.');
    }

    const isOwnerOrAdmin =
      report.user_id === req.user!.id || req.user!.role === 'admin';
    const approvedFoundIds = await getApprovedFoundReportIdsForUser(req.user!.id);
    const canSeeImages = isAuthorizedForFoundImages(
      req.user,
      report.user_id,
      report.id,
      approvedFoundIds
    );
    const imgMap = canSeeImages
      ? await fetchAuthorizedImagesMap('found', [report.id])
      : new Map<string, ItemImage[]>();

    const { count: attrCount } = await supabase
      .from('private_item_attributes')
      .select('id', { count: 'exact', head: true })
      .eq('report_type', 'found')
      .eq('report_id', report.id);

    let privateAttributes: unknown[] | undefined;
    if (isOwnerOrAdmin) {
      const { data: attrs } = await supabase
        .from('private_item_attributes')
        .select('*')
        .eq('report_type', 'found')
        .eq('report_id', report.id);
      privateAttributes = attrs ?? [];
    }

    res.json({
      success: true,
      data: {
        ...report,
        images: imgMap.get(report.id) ?? [],
        private_attribute_count: attrCount ?? 0,
        ...(isOwnerOrAdmin ? { private_attributes: privateAttributes } : {}),
      },
    });
  } catch (err) {
    next(err);
  }
});

reportsRouter.post('/found', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = createFoundReportSchema.parse(req.body);
    const supabase = getServiceSupabase();

    const { private_attributes, ...reportFields } = parsed;

    const { data: created, error } = await supabase
      .from('found_reports')
      .insert({
        ...reportFields,
        user_id: req.user!.id,
      })
      .select('*')
      .single();

    if (error || !created) {
      throw new HttpError(500, 'CREATE_FOUND_FAILED', 'Failed to create found report.');
    }

    await supabase.from('private_item_attributes').insert(
      private_attributes.map((attr) => ({
        report_type: 'found',
        report_id: created.id,
        owner_id: req.user!.id,
        attribute_key: attr.attribute_key,
        question_prompt: attr.question_prompt,
        expected_answer: attr.expected_answer,
        hint: attr.hint ?? null,
      }))
    );

    const matches = await runMatchingForReport('found', created.id).catch(() => []);

    res.status(201).json({
      success: true,
      data: {
        report: created,
        matchesFound: matches.length,
      },
    });
  } catch (err) {
    next(err);
  }
});

reportsRouter.patch('/found/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = updateFoundReportSchema.parse(req.body);
    const supabase = getServiceSupabase();

    const { data: existing } = await supabase
      .from('found_reports')
      .select('id, user_id')
      .eq('id', req.params.id)
      .single();

    if (!existing) throw new HttpError(404, 'NOT_FOUND', 'Found report not found.');
    if (existing.user_id !== req.user!.id && req.user!.role !== 'admin') {
      throw new HttpError(403, 'FORBIDDEN', 'You can only edit your own found reports.');
    }

    const { private_attributes, ...updates } = parsed;

    const { data: updated, error } = await supabase
      .from('found_reports')
      .update(updates)
      .eq('id', existing.id)
      .select('*')
      .single();

    if (error || !updated) {
      throw new HttpError(500, 'UPDATE_FOUND_FAILED', 'Failed to update found report.');
    }

    if (private_attributes && private_attributes.length > 0) {
      await supabase
        .from('private_item_attributes')
        .delete()
        .eq('report_type', 'found')
        .eq('report_id', existing.id);

      await supabase.from('private_item_attributes').insert(
        private_attributes.map((attr) => ({
          report_type: 'found',
          report_id: existing.id,
          owner_id: existing.user_id,
          attribute_key: attr.attribute_key,
          question_prompt: attr.question_prompt,
          expected_answer: attr.expected_answer,
          hint: attr.hint ?? null,
        }))
      );
    }

    await runMatchingForReport('found', existing.id).catch(() => []);

    res.json({
      success: true,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
});

reportsRouter.delete('/found/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const supabase = getServiceSupabase();
    const { data: existing } = await supabase
      .from('found_reports')
      .select('id, user_id')
      .eq('id', req.params.id)
      .single();

    if (!existing) throw new HttpError(404, 'NOT_FOUND', 'Found report not found.');
    if (existing.user_id !== req.user!.id && req.user!.role !== 'admin') {
      throw new HttpError(403, 'FORBIDDEN', 'You can only delete your own found reports.');
    }

    await supabase
      .from('private_item_attributes')
      .delete()
      .eq('report_type', 'found')
      .eq('report_id', existing.id);

    const { error } = await supabase.from('found_reports').delete().eq('id', existing.id);
    if (error) throw new HttpError(500, 'DELETE_FAILED', 'Failed to delete found report.');

    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});
