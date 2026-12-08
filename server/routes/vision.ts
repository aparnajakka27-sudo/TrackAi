import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  ITEM_CATEGORIES,
  MAX_IMAGE_SIZE_BYTES,
} from '../../shared/constants.js';
import { optionalAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { aiMatchingLimiter } from '../middleware/rateLimit.js';
import { HttpError } from '../middleware/errorHandler.js';
import { getServiceSupabase } from '../lib/supabase.js';
import { matchesImageMagicBytes } from '../lib/imageValidation.js';
import { analyzeImageWithGemini } from '../services/visionService.js';
import { computeColorSimilarity, jaccardSimilarity, tokenize } from '../services/matchingEngine.js';
import {
  getApprovedFoundReportIdsForUser,
  isAuthorizedForFoundImages,
  isAuthorizedForLostImages,
  signImagesIfAuthorized,
} from '../services/imageAccessService.js';
import type { ItemImage } from '../../shared/types.js';

export const visionRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (
      ALLOWED_IMAGE_MIME_TYPES.includes(
        file.mimetype as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
      )
    ) {
      cb(null, true);
    } else {
      cb(
        new HttpError(
          400,
          'INVALID_IMAGE_TYPE',
          'Only JPEG, PNG, and WebP images are permitted.'
        )
      );
    }
  },
});

visionRouter.post(
  '/analyze',
  optionalAuth,
  aiMatchingLimiter,
  upload.single('image'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const file = req.file;
      if (!file) {
        throw new HttpError(400, 'NO_FILE', 'An image file is required for AI Vision analysis.');
      }
      if (!matchesImageMagicBytes(file.buffer, file.mimetype)) {
        throw new HttpError(
          400,
          'INVALID_IMAGE_SIGNATURE',
          'File binary content does not match a valid JPEG, PNG, or WebP image.'
        );
      }

      const analysis = await analyzeImageWithGemini(file.buffer, file.mimetype);
      res.json({
        success: true,
        data: analysis,
      });
    } catch (err) {
      next(err);
    }
  }
);

const visualSearchSchema = z.object({
  category: z.enum(ITEM_CATEGORIES).optional(),
  object_type: z.string().trim().max(120).optional(),
  main_colors: z.array(z.string()).max(6).default([]),
  brand_or_model: z.string().trim().max(120).optional(),
  public_summary: z.string().trim().max(600).default(''),
  distinctive_characteristics: z.array(z.string()).max(8).default([]),
  report_type: z.enum(['all', 'lost', 'found']).default('all'),
});

/**
 * Searches active public lost & found reports using extracted visual attributes.
 * Strictly obeys private attribute and private image authorization rules.
 */
visionRouter.post(
  '/visual-search',
  optionalAuth,
  aiMatchingLimiter,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const query = visualSearchSchema.parse(req.body);
      const supabase = getServiceSupabase();

      const queryTokens = tokenize(
        `${query.object_type ?? ''} ${query.public_summary} ${
          query.brand_or_model && query.brand_or_model !== 'Not identified'
            ? query.brand_or_model
            : ''
        } ${query.distinctive_characteristics.join(' ')}`
      );
      const primaryColor = query.main_colors[0] || '';

      const candidates: Array<{
        report_type: 'lost' | 'found';
        report: Record<string, unknown>;
        similarity_score: number;
      }> = [];

      if (query.report_type === 'all' || query.report_type === 'lost') {
        const { data: lostRows } = await supabase
          .from('lost_reports')
          .select(
            'id, user_id, title, category, description, brand, color, distinctive_features, last_seen_location, date_lost, status, created_at'
          )
          .neq('status', 'closed')
          .order('created_at', { ascending: false })
          .limit(50);

        const authorizedLostIds = (lostRows ?? [])
          .filter((r) => isAuthorizedForLostImages(req.user, r.user_id))
          .map((r) => r.id);

        const { data: lostImgs } =
          authorizedLostIds.length > 0
            ? await supabase
                .from('item_images')
                .select('*')
                .eq('report_type', 'lost')
                .in('report_id', authorizedLostIds)
            : { data: [] };

        const signedLostMap = new Map<string, ItemImage[]>();
        for (const img of await signImagesIfAuthorized((lostImgs ?? []) as ItemImage[], true, 300)) {
          const arr = signedLostMap.get(img.report_id) ?? [];
          arr.push(img);
          signedLostMap.set(img.report_id, arr);
        }

        for (const r of lostRows ?? []) {
          const catScore = query.category && r.category === query.category ? 1 : 0.15;
          const textScore = Math.min(
            1,
            jaccardSimilarity(
              queryTokens,
              tokenize(`${r.title} ${r.description} ${r.brand ?? ''} ${r.distinctive_features ?? ''}`)
            ) * 2.2
          );
          const colorScore = primaryColor
            ? computeColorSimilarity(primaryColor, r.color).score
            : 0.5;
          const score = Number((catScore * 0.35 + textScore * 0.4 + colorScore * 0.25).toFixed(3));
          if (score >= 0.28) {
            candidates.push({
              report_type: 'lost',
              report: {
                ...r,
                report_type: 'lost',
                images: signedLostMap.get(r.id) ?? [],
              },
              similarity_score: score,
            });
          }
        }
      }

      if (query.report_type === 'all' || query.report_type === 'found') {
        const { data: foundRows } = await supabase
          .from('found_reports')
          .select(
            'id, user_id, title, category, public_description, color, appearance_notes, found_location, date_found, custody_status, status, created_at'
          )
          .neq('status', 'closed')
          .order('created_at', { ascending: false })
          .limit(50);

        const approvedFoundIds = await getApprovedFoundReportIdsForUser(req.user?.id);
        const authorizedFoundIds = (foundRows ?? [])
          .filter((r) => isAuthorizedForFoundImages(req.user, r.user_id, r.id, approvedFoundIds))
          .map((r) => r.id);

        const { data: foundImgs } =
          authorizedFoundIds.length > 0
            ? await supabase
                .from('item_images')
                .select('*')
                .eq('report_type', 'found')
                .in('report_id', authorizedFoundIds)
            : { data: [] };

        const signedFoundMap = new Map<string, ItemImage[]>();
        for (const img of await signImagesIfAuthorized((foundImgs ?? []) as ItemImage[], true, 300)) {
          const arr = signedFoundMap.get(img.report_id) ?? [];
          arr.push(img);
          signedFoundMap.set(img.report_id, arr);
        }

        for (const r of foundRows ?? []) {
          const catScore = query.category && r.category === query.category ? 1 : 0.15;
          const textScore = Math.min(
            1,
            jaccardSimilarity(
              queryTokens,
              tokenize(`${r.title} ${r.public_description} ${r.appearance_notes ?? ''}`)
            ) * 2.2
          );
          const colorScore = primaryColor
            ? computeColorSimilarity(primaryColor, r.color).score
            : 0.5;
          const score = Number((catScore * 0.35 + textScore * 0.4 + colorScore * 0.25).toFixed(3));
          if (score >= 0.28) {
            candidates.push({
              report_type: 'found',
              report: {
                ...r,
                report_type: 'found',
                images: signedFoundMap.get(r.id) ?? [],
              },
              similarity_score: score,
            });
          }
        }
      }

      candidates.sort((a, b) => b.similarity_score - a.similarity_score);

      res.json({
        success: true,
        data: candidates.slice(0, 12),
      });
    } catch (err) {
      next(err);
    }
  }
);
