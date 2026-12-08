import { z } from 'zod';
import {
  CONTACT_METHODS,
  CUSTODY_STATUSES,
  ITEM_CATEGORIES,
  MATCH_STATUSES,
  REPORT_STATUSES,
} from '../../shared/constants.js';

const validReportDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD format')
  .refine((val) => {
    const [y, m, d] = val.split('-').map(Number);
    const parsed = new Date(Date.UTC(y, m - 1, d));
    return (
      parsed.getUTCFullYear() === y &&
      parsed.getUTCMonth() === m - 1 &&
      parsed.getUTCDate() === d
    );
  }, 'Date does not exist in calendar')
  .refine((val) => {
    const [y, m, d] = val.split('-').map(Number);
    const parsed = Date.UTC(y, m - 1, d);
    return parsed <= Date.now() + 24 * 60 * 60 * 1000;
  }, 'Date cannot be in the future');

export const privateAttributeInputSchema = z.object({
  attribute_key: z.string().trim().min(2).max(100),
  question_prompt: z.string().trim().min(5).max(300),
  expected_answer: z.string().trim().min(1).max(500),
  hint: z.string().trim().max(200).optional(),
});

export const createLostReportSchema = z.object({
  title: z.string().trim().min(3).max(160),
  category: z.enum(ITEM_CATEGORIES),
  description: z.string().trim().min(10).max(4000),
  brand: z.string().trim().max(120).optional().nullable(),
  color: z.string().trim().min(2).max(80),
  distinctive_features: z.string().trim().max(1000).optional().nullable(),
  last_seen_location: z.string().trim().min(2).max(240),
  location_lat: z.number().min(-90).max(90).optional().nullable(),
  location_lng: z.number().min(-180).max(180).optional().nullable(),
  date_lost: validReportDateSchema,
  approximate_time: z.string().trim().max(80).optional().nullable(),
  preferred_contact_method: z.enum(CONTACT_METHODS).default('in_app_messaging'),
  private_attributes: z.array(privateAttributeInputSchema).max(10).default([]),
});

export const updateLostReportSchema = createLostReportSchema
  .partial()
  .extend({
    status: z.enum(REPORT_STATUSES).optional(),
  });

export const createFoundReportSchema = z.object({
  title: z.string().trim().min(3).max(160),
  category: z.enum(ITEM_CATEGORIES),
  public_description: z.string().trim().min(10).max(4000),
  color: z.string().trim().min(2).max(80),
  appearance_notes: z.string().trim().max(1000).optional().nullable(),
  found_location: z.string().trim().min(2).max(240),
  location_lat: z.number().min(-90).max(90).optional().nullable(),
  location_lng: z.number().min(-180).max(180).optional().nullable(),
  date_found: validReportDateSchema,
  approximate_time: z.string().trim().max(80).optional().nullable(),
  custody_status: z.enum(CUSTODY_STATUSES).default('with_finder'),
  safe_contact_preference: z.enum(CONTACT_METHODS).default('in_app_messaging'),
  private_attributes: z
    .array(privateAttributeInputSchema)
    .min(1, 'At least one private verification attribute is required for privacy-first ownership verification.')
    .max(10),
});

export const updateFoundReportSchema = createFoundReportSchema
  .partial()
  .extend({
    status: z.enum(REPORT_STATUSES).optional(),
  });

export const requestVerificationSchema = z.object({
  match_id: z.string().uuid(),
});

export const submitVerificationSchema = z.object({
  answers: z
    .array(
      z.object({
        question_id: z.string().uuid(),
        answer: z.string().trim().min(1).max(500),
      })
    )
    .min(1),
});

export const adminVerificationDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  reviewer_notes: z.string().trim().min(3).max(1000),
});

export const updateMatchStatusSchema = z.object({
  status: z.enum(MATCH_STATUSES),
});

export const scheduleRecoverySchema = z.object({
  handoff_location: z.string().trim().min(3).max(240),
  handoff_scheduled_at: z.string().datetime().optional().nullable(),
  handoff_notes: z.string().trim().max(1000).optional().nullable(),
});

export const sendMessageSchema = z.object({
  body: z.string().trim().min(1).max(2000),
});

export const createUserReportSchema = z.object({
  target_type: z.enum(['lost_report', 'found_report', 'message', 'user']),
  target_id: z.string().uuid(),
  reason: z.string().trim().min(3).max(200),
  details: z.string().trim().max(2000).optional(),
});

export const updateProfileSchema = z.object({
  full_name: z.string().trim().min(1).max(120).optional(),
  preferred_theme: z.enum(['light', 'dark']).optional(),
});
