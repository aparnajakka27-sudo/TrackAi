import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { ITEM_CATEGORIES } from '../../shared/constants.js';
import type { VisionAnalysisResult } from '../../shared/types.js';
import { getConfigStatus, getEnv } from '../config/env.js';
import { AppNotConfiguredError } from '../lib/supabase.js';
import { HttpError } from '../middleware/errorHandler.js';

const visionResponseSchema = z.object({
  category: z.enum(ITEM_CATEGORIES),
  object_type: z.string().trim().min(2).max(120),
  suggested_title: z.string().trim().min(3).max(160),
  main_colors: z.array(z.string().trim().min(1)).max(6),
  shape_and_appearance: z.string().trim().min(2).max(400),
  brand_or_model: z.string().trim().min(1).max(120),
  visible_text: z.string().trim().min(1).max(300),
  distinctive_characteristics: z.array(z.string().trim().min(1)).max(8),
  other_detected_objects: z.array(z.string().trim().min(1)).max(8),
  confidence: z.number().min(0).max(1).nullable(),
  bounding_boxes: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(80),
        box_2d: z.tuple([
          z.number().min(0).max(1000),
          z.number().min(0).max(1000),
          z.number().min(0).max(1000),
          z.number().min(0).max(1000),
        ]),
      })
    )
    .max(6)
    .default([]),
  public_summary: z.string().trim().min(10).max(600),
});

export async function analyzeImageWithGemini(
  imageBuffer: Buffer,
  mimeType: string
): Promise<VisionAnalysisResult> {
  const config = getConfigStatus();
  const env = getEnv();

  if (!config.geminiConfigured) {
    throw new AppNotConfiguredError(
      'GEMINI_NOT_CONFIGURED',
      'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY to .env to enable real AI Vision object detection.'
    );
  }

  const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });

  const prompt = `You are the TRACE AI computer-vision analyst for a Lost & Found platform.
Inspect the attached image carefully and extract ONLY objectively observable visual attributes.

STRICT RULES:
1. NEVER guess or invent brands, model numbers, serial numbers, or personal names. If a brand/model is not clearly visible or unmistakable, set "brand_or_model" to "Not identified".
2. If no text is clearly legible on the object, set "visible_text" to "Not identified".
3. Do NOT reveal sensitive personal details (full credit card numbers, ID numbers, phone numbers, addresses) in "public_summary" or "visible_text" — redact them if present.
4. "category" MUST be one of: ${ITEM_CATEGORIES.join(', ')}.
5. For "bounding_boxes", return normalized [ymin, xmin, ymax, xmax] coordinates on a 0-1000 scale for the primary object (and optionally prominent secondary objects). If localization is uncertain, return [].
6. Return ONLY valid JSON matching this schema:
{
  "category": string,
  "object_type": string,
  "suggested_title": string,
  "main_colors": string[],
  "shape_and_appearance": string,
  "brand_or_model": string,
  "visible_text": string,
  "distinctive_characteristics": string[],
  "other_detected_objects": string[],
  "confidence": number | null,
  "bounding_boxes": [{ "label": string, "box_2d": [number, number, number, number] }],
  "public_summary": string
}`;

  let rawText = '';
  const GEMINI_TIMEOUT_MS = 25_000;
  try {
    let timeoutHandle: NodeJS.Timeout | undefined;
    const response = await Promise.race([
      ai.models.generateContent({
        model: env.geminiModel,
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data: imageBuffer.toString('base64'),
                },
              },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          temperature: 0.15,
        },
      }),
      new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(
          () => reject(new Error('GEMINI_TIMEOUT')),
          GEMINI_TIMEOUT_MS
        );
      }),
    ]).finally(() => {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    });
    rawText = response.text?.trim() || '';
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gemini Vision request failed.';
    if (msg.includes('GEMINI_TIMEOUT') || msg.toLowerCase().includes('timeout')) {
      throw new HttpError(
        504,
        'GEMINI_TIMEOUT',
        'AI Vision request timed out. Please retry with a clear photograph.'
      );
    }
    if (msg.includes('429') || msg.toLowerCase().includes('resource_exhausted') || msg.toLowerCase().includes('quota')) {
      throw new HttpError(
        429,
        'GEMINI_RATE_LIMITED',
        'AI Vision service is temporarily busy. Please wait a moment and retry.'
      );
    }
    throw new HttpError(
      502,
      'GEMINI_VISION_ERROR',
      msg.includes('NOT_FOUND')
        ? `Configured Gemini model (${env.geminiModel}) is unavailable. Check GEMINI_MODEL in .env.`
        : 'AI Vision analysis service could not process the image right now.'
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new HttpError(
      502,
      'GEMINI_INVALID_RESPONSE',
      'AI Vision returned an unreadable response. Please retry.'
    );
  }

  const validated = visionResponseSchema.safeParse(parsed);
  if (!validated.success) {
    throw new HttpError(
      502,
      'GEMINI_INVALID_SCHEMA',
      'AI Vision output failed structured schema validation. Please retry.'
    );
  }

  return {
    ...validated.data,
    brand_or_model: validated.data.brand_or_model || 'Not identified',
    visible_text: validated.data.visible_text || 'Not identified',
    model_used: env.geminiModel,
  };
}
