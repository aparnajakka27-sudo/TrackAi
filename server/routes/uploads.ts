import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { uploadLimiter } from '../middleware/rateLimit.js';
import { getEnv } from '../config/env.js';
import { getServiceSupabase } from '../lib/supabase.js';
import { matchesImageMagicBytes } from '../lib/imageValidation.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_SIZE_BYTES,
} from '../../shared/constants.js';
import { createAuthorizedSignedUrl } from '../services/imageAccessService.js';

export const uploadsRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: 4,
  },
  fileFilter: (_req, file, cb) => {
    if (
      ALLOWED_IMAGE_MIME_TYPES.includes(
        file.mimetype as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
      )
    ) {
      cb(null, true);
    } else {
      cb(new HttpError(400, 'INVALID_IMAGE_TYPE', 'Only JPEG, PNG, and WebP images are permitted.'));
    }
  },
});

uploadsRouter.post(
  '/image',
  requireAuth,
  uploadLimiter,
  upload.single('image'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const file = req.file;
      if (!file) {
        throw new HttpError(400, 'NO_FILE', 'Image file is required.');
      }

      const reportType = req.body.report_type;
      const reportId = req.body.report_id;
      const isPrimary = req.body.is_primary === 'true' || req.body.is_primary === true;

      if (reportType !== 'lost' && reportType !== 'found') {
        throw new HttpError(400, 'INVALID_REPORT_TYPE', 'report_type must be "lost" or "found".');
      }
      if (!reportId || typeof reportId !== 'string' || !z.string().uuid().safeParse(reportId).success) {
        throw new HttpError(400, 'INVALID_REPORT_ID', 'Valid UUID report_id is required.');
      }
      if (!matchesImageMagicBytes(file.buffer, file.mimetype)) {
        throw new HttpError(
          400,
          'INVALID_IMAGE_SIGNATURE',
          'File binary content does not match a valid JPEG, PNG, or WebP image.'
        );
      }

      const supabase = getServiceSupabase();
      const table = reportType === 'lost' ? 'lost_reports' : 'found_reports';

      const { data: report } = await supabase
        .from(table)
        .select('id, user_id')
        .eq('id', reportId)
        .single();

      if (!report) {
        throw new HttpError(404, 'REPORT_NOT_FOUND', 'Target report not found.');
      }
      if (report.user_id !== req.user!.id && req.user!.role !== 'admin') {
        throw new HttpError(403, 'FORBIDDEN', 'You can only upload images to your own reports.');
      }

      const ext =
        file.mimetype === 'image/png'
          ? 'png'
          : file.mimetype === 'image/webp'
            ? 'webp'
            : 'jpg';
      const storagePath = `${req.user!.id}/${reportType}/${reportId}/${crypto.randomUUID()}.${ext}`;
      const bucket = getEnv().storageBucket;

      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(storagePath, file.buffer, {
          contentType: file.mimetype,
          upsert: false,
        });

      if (uploadError) {
        throw new HttpError(
          500,
          'STORAGE_UPLOAD_FAILED',
          `Image upload to storage failed: ${uploadError.message}`
        );
      }

      const { data: record, error: dbErr } = await supabase
        .from('item_images')
        .insert({
          report_type: reportType,
          report_id: reportId,
          uploader_id: req.user!.id,
          storage_path: storagePath,
          public_url: null,
          mime_type: file.mimetype,
          file_size: file.size,
          is_primary: isPrimary,
        })
        .select('*')
        .single();

      if (dbErr || !record) {
        throw new HttpError(500, 'IMAGE_RECORD_FAILED', 'Uploaded image could not be saved.');
      }

      const isAuthorizedUploader =
        record.uploader_id === req.user!.id || req.user!.role === 'admin';
      const signedUrl = await createAuthorizedSignedUrl(
        storagePath,
        isAuthorizedUploader,
        300
      );

      res.status(201).json({
        success: true,
        data: {
          ...record,
          public_url: signedUrl,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);
