import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { getConfigStatus, getEnv } from '../config/env.js';
import { getServiceSupabase } from '../lib/supabase.js';
import { createNotification } from './notificationService.js';
import type {
  FoundReport,
  ItemImage,
  LostReport,
  MatchExplanation,
  MatchRecord,
} from '../../shared/types.js';

const geminiOutputSchema = z.object({
  ai_score: z.number().min(0).max(1),
  summary: z.string().min(5).max(800),
  similar_characteristics: z.array(z.string()).max(10),
  conflicting_characteristics: z.array(z.string()).max(10),
  uncertainty_indicators: z.array(z.string()).max(10),
  time_compatibility: z.string().max(300),
  location_compatibility: z.string().max(300),
  image_analysis_note: z.string().max(400),
});

const COLOR_FAMILIES: Record<string, string[]> = {
  black: ['black', 'charcoal', 'obsidian', 'matte black', 'jet', 'ebony', 'dark'],
  white: ['white', 'ivory', 'cream', 'pearl', 'off-white', 'silver-white'],
  gray: ['gray', 'grey', 'slate', 'graphite', 'space gray', 'silver', 'metallic'],
  blue: ['blue', 'navy', 'cobalt', 'teal', 'cyan', 'sky', 'indigo', 'royal'],
  red: ['red', 'crimson', 'maroon', 'burgundy', 'scarlet', 'coral'],
  green: ['green', 'olive', 'emerald', 'mint', 'sage', 'forest'],
  brown: ['brown', 'tan', 'beige', 'khaki', 'leather', 'camel', 'bronze'],
  yellow: ['yellow', 'gold', 'amber', 'mustard'],
  purple: ['purple', 'violet', 'lavender', 'plum'],
  pink: ['pink', 'rose', 'magenta'],
  orange: ['orange', 'copper', 'peach'],
};

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'in', 'on', 'at', 'to', 'for', 'with',
  'is', 'was', 'it', 'my', 'near', 'by', 'from', 'this', 'that', 'around',
]);

export function tokenize(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

export function jaccardSimilarity(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function getColorFamily(color: string): string | null {
  const lower = color.toLowerCase();
  for (const [family, terms] of Object.entries(COLOR_FAMILIES)) {
    if (terms.some((t) => lower.includes(t))) {
      return family;
    }
  }
  return null;
}

export function computeColorSimilarity(c1: string, c2: string): {
  score: number;
  note: string;
  conflict: string | null;
} {
  const n1 = c1.trim().toLowerCase();
  const n2 = c2.trim().toLowerCase();
  if (!n1 || !n2) {
    return { score: 0.3, note: 'Color data incomplete', conflict: null };
  }
  if (n1 === n2 || n1.includes(n2) || n2.includes(n1)) {
    return { score: 1, note: `Exact color alignment (${c1} / ${c2})`, conflict: null };
  }
  const f1 = getColorFamily(n1);
  const f2 = getColorFamily(n2);
  if (f1 && f2 && f1 === f2) {
    return { score: 0.75, note: `Same color family (${f1}: ${c1} vs ${c2})`, conflict: null };
  }
  return {
    score: 0.05,
    note: `Colors differ (${c1} vs ${c2})`,
    conflict: `Color mismatch: lost "${c1}" vs found "${c2}"`,
  };
}

export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeLocationSimilarity(
  lost: Pick<LostReport, 'last_seen_location' | 'location_lat' | 'location_lng'>,
  found: Pick<FoundReport, 'found_location' | 'location_lat' | 'location_lng'>
): { score: number; summary: string; conflict: string | null } {
  if (
    typeof lost.location_lat === 'number' &&
    typeof lost.location_lng === 'number' &&
    typeof found.location_lat === 'number' &&
    typeof found.location_lng === 'number'
  ) {
    const km = haversineKm(
      lost.location_lat,
      lost.location_lng,
      found.location_lat,
      found.location_lng
    );
    if (km <= 0.5) {
      return { score: 1, summary: `Very close geographic proximity (~${km.toFixed(2)} km apart)`, conflict: null };
    }
    if (km <= 3) {
      return { score: 0.8, summary: `Same neighborhood/campus (${km.toFixed(1)} km apart)`, conflict: null };
    }
    if (km <= 15) {
      return { score: 0.5, summary: `Within ${km.toFixed(1)} km radius`, conflict: null };
    }
    return {
      score: 0.15,
      summary: `Locations are ${km.toFixed(1)} km apart`,
      conflict: `Geographic distance is ${km.toFixed(1)} km`,
    };
  }

  const lostTokens = tokenize(lost.last_seen_location);
  const foundTokens = tokenize(found.found_location);
  const overlap = jaccardSimilarity(lostTokens, foundTokens);

  if (overlap >= 0.5) {
    return {
      score: 0.9,
      summary: `Strong location match ("${lost.last_seen_location}" vs "${found.found_location}")`,
      conflict: null,
    };
  }
  if (overlap > 0) {
    return {
      score: 0.65,
      summary: `Partial location overlap ("${lost.last_seen_location}" vs "${found.found_location}")`,
      conflict: null,
    };
  }
  return {
    score: 0.25,
    summary: `Different location descriptions ("${lost.last_seen_location}" vs "${found.found_location}") — coordinates not provided`,
    conflict: null,
  };
}

export function computeTimeSimilarity(dateLostStr: string, dateFoundStr: string): {
  score: number;
  summary: string;
  conflict: string | null;
} {
  const lostTime = new Date(dateLostStr).getTime();
  const foundTime = new Date(dateFoundStr).getTime();
  if (Number.isNaN(lostTime) || Number.isNaN(foundTime)) {
    return { score: 0.4, summary: 'Dates could not be compared precisely', conflict: null };
  }

  const diffDays = (foundTime - lostTime) / (1000 * 60 * 60 * 24);

  // Found more than 1 day BEFORE item was reportedly lost -> timeline conflict
  if (diffDays < -1) {
    return {
      score: 0.05,
      summary: `Found ${Math.abs(Math.round(diffDays))} day(s) before reported lost date`,
      conflict: `Timeline anomaly: found date (${dateFoundStr}) precedes lost date (${dateLostStr})`,
    };
  }
  if (diffDays <= 1) {
    return { score: 1, summary: `Same day or within 24 hours (${dateLostStr} -> ${dateFoundStr})`, conflict: null };
  }
  if (diffDays <= 7) {
    return { score: 0.85, summary: `Found ${Math.round(diffDays)} day(s) after loss`, conflict: null };
  }
  if (diffDays <= 30) {
    return { score: 0.55, summary: `Found ${Math.round(diffDays)} day(s) after loss`, conflict: null };
  }
  return {
    score: 0.25,
    summary: `Found ${Math.round(diffDays)} day(s) later`,
    conflict: `Large time gap (${Math.round(diffDays)} days between lost and found)`,
  };
}

export function computeDeterministicMatch(
  lost: LostReport,
  found: FoundReport
): {
  score: number;
  explanation: MatchExplanation;
} {
  const similar: string[] = [];
  const conflicts: string[] = [];
  const uncertainties: string[] = [];

  // 1. Category
  const categoryScore = lost.category === found.category ? 1 : 0.1;
  if (lost.category === found.category) {
    similar.push(`Identical item category: ${lost.category}`);
  } else {
    conflicts.push(`Different categories: "${lost.category}" vs "${found.category}"`);
  }

  // 2. Semantic/text overlap across title + description + distinctive/appearance
  const lostTextTokens = tokenize(
    `${lost.title} ${lost.description} ${lost.distinctive_features ?? ''} ${lost.brand ?? ''}`
  );
  const foundTextTokens = tokenize(
    `${found.title} ${found.public_description} ${found.appearance_notes ?? ''}`
  );
  const textOverlap = jaccardSimilarity(lostTextTokens, foundTextTokens);
  if (textOverlap >= 0.25) {
    const shared = [...new Set(lostTextTokens.filter((t) => foundTextTokens.includes(t)))].slice(0, 6);
    similar.push(`Shared descriptive terms: ${shared.join(', ')}`);
  } else {
    uncertainties.push('Limited exact keyword overlap in public descriptions');
  }

  // 3. Color
  const colorRes = computeColorSimilarity(lost.color, found.color);
  if (colorRes.score >= 0.75) similar.push(colorRes.note);
  if (colorRes.conflict) conflicts.push(colorRes.conflict);

  // 4. Brand check (against found public text)
  let brandScore = 0.5;
  if (lost.brand && lost.brand.trim().length > 0) {
    const brandLower = lost.brand.trim().toLowerCase();
    const foundFull = `${found.title} ${found.public_description} ${found.appearance_notes ?? ''}`.toLowerCase();
    if (foundFull.includes(brandLower)) {
      brandScore = 1;
      similar.push(`Brand "${lost.brand}" mentioned in found report`);
    } else {
      brandScore = 0.4;
      uncertainties.push(`Finder did not mention brand "${lost.brand}" publicly`);
    }
  }

  // 5. Time proximity
  const timeRes = computeTimeSimilarity(lost.date_lost, found.date_found);
  if (timeRes.score >= 0.8) similar.push(timeRes.summary);
  if (timeRes.conflict) conflicts.push(timeRes.conflict);

  // 6. Location proximity
  const locRes = computeLocationSimilarity(lost, found);
  if (locRes.score >= 0.65) similar.push(locRes.summary);
  if (locRes.conflict) conflicts.push(locRes.conflict);

  const weighted =
    categoryScore * 0.22 +
    Math.min(1, textOverlap * 2.2) * 0.26 +
    colorRes.score * 0.16 +
    brandScore * 0.1 +
    timeRes.score * 0.13 +
    locRes.score * 0.13;

  const deterministicScore = Number(Math.max(0, Math.min(1, weighted)).toFixed(3));

  const lostHasImgs = (lost.images?.length ?? 0) > 0;
  const foundHasImgs = (found.images?.length ?? 0) > 0;

  let imageNote = 'No photographs attached to compare.';
  if (lostHasImgs || foundHasImgs) {
    imageNote =
      'Deterministic fallback does not inspect image pixels. Configure GEMINI_API_KEY for multimodal vision comparison.';
  }

  return {
    score: deterministicScore,
    explanation: {
      summary: `Deterministic similarity estimate is ${Math.round(
        deterministicScore * 100
      )}% based on category, public description tokens, color, time, and location proximity.`,
      similar_characteristics: similar,
      conflicting_characteristics: conflicts,
      uncertainty_indicators: [
        ...uncertainties,
        'Score is a system similarity estimate, not a verified ownership determination.',
      ],
      time_compatibility: timeRes.summary,
      location_compatibility: locRes.summary,
      image_analysis_note: imageNote,
    },
  };
}

async function fetchImageAsInlinePart(
  img: ItemImage,
  allowedBaseUrl: string
): Promise<{ inlineData: { mimeType: string; data: string } } | null> {
  try {
    let targetUrl = img.public_url ?? null;
    if (!targetUrl && img.storage_path) {
      const supabase = getServiceSupabase();
      const bucket = getEnv().storageBucket;
      const { data } = await supabase.storage
        .from(bucket)
        .createSignedUrl(img.storage_path, 60);
      targetUrl = data?.signedUrl ?? null;
    }
    if (!targetUrl) return null;
    if (allowedBaseUrl && !targetUrl.startsWith(allowedBaseUrl)) {
      return null;
    }
    const resp = await fetch(targetUrl);
    if (!resp.ok) return null;
    const arrayBuf = await resp.arrayBuffer();
    if (arrayBuf.byteLength > 3 * 1024 * 1024) return null;
    return {
      inlineData: {
        mimeType: img.mime_type,
        data: Buffer.from(arrayBuf).toString('base64'),
      },
    };
  } catch {
    return null;
  }
}

export async function evaluatePairWithAI(
  lost: LostReport,
  found: FoundReport
): Promise<{
  confidence_score: number;
  deterministic_score: number;
  ai_score: number | null;
  scoring_mode: 'gemini_and_deterministic' | 'deterministic_fallback';
  model_used: string | null;
  explanation: MatchExplanation;
}> {
  const det = computeDeterministicMatch(lost, found);
  const config = getConfigStatus();
  const env = getEnv();

  if (!config.geminiConfigured) {
    return {
      confidence_score: det.score,
      deterministic_score: det.score,
      ai_score: null,
      scoring_mode: 'deterministic_fallback',
      model_used: null,
      explanation: det.explanation,
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });

    // Strictly public fields ONLY — never include private_item_attributes or user emails/PII.
    const publicPayload = {
      lost_report: {
        title: lost.title,
        category: lost.category,
        description: lost.description,
        brand: lost.brand ?? null,
        color: lost.color,
        distinctive_features: lost.distinctive_features ?? null,
        last_seen_location: lost.last_seen_location,
        date_lost: lost.date_lost,
        approximate_time: lost.approximate_time ?? null,
      },
      found_report: {
        title: found.title,
        category: found.category,
        public_description: found.public_description,
        color: found.color,
        appearance_notes: found.appearance_notes ?? null,
        found_location: found.found_location,
        date_found: found.date_found,
        approximate_time: found.approximate_time ?? null,
        custody_status: found.custody_status,
      },
      deterministic_baseline: {
        score: det.score,
        time_compatibility: det.explanation.time_compatibility,
        location_compatibility: det.explanation.location_compatibility,
      },
    };

    const parts: Array<
      { text: string } | { inlineData: { mimeType: string; data: string } }
    > = [];

    const lostImageParts = await Promise.all(
      (lost.images ?? []).slice(0, 2).map((img) => fetchImageAsInlinePart(img, env.supabaseUrl))
    );
    const foundImageParts = await Promise.all(
      (found.images ?? []).slice(0, 2).map((img) => fetchImageAsInlinePart(img, env.supabaseUrl))
    );
    const validLostImgs = lostImageParts.filter(Boolean) as Array<{
      inlineData: { mimeType: string; data: string };
    }>;
    const validFoundImgs = foundImageParts.filter(Boolean) as Array<{
      inlineData: { mimeType: string; data: string };
    }>;

    const hasBothImages = validLostImgs.length > 0 && validFoundImgs.length > 0;
    const hasAnyImage = validLostImgs.length > 0 || validFoundImgs.length > 0;

    parts.push({
      text: `You are the TRACE AI matching analyst. Compare the following PUBLIC lost report and PUBLIC found report.
Rules:
1. Never invent missing details or assume ownership.
2. Treat your score strictly as an uncalibrated similarity estimate between 0.0 and 1.0.
3. Explicitly list conflicts and uncertainties.
4. Only comment on visual image comparison if images were actually attached; otherwise state clearly that images were not available for comparison.
5. Return ONLY valid JSON matching the schema:
{
  "ai_score": number (0..1),
  "summary": string,
  "similar_characteristics": string[],
  "conflicting_characteristics": string[],
  "uncertainty_indicators": string[],
  "time_compatibility": string,
  "location_compatibility": string,
  "image_analysis_note": string
}

Images attached: lost=${validLostImgs.length}, found=${validFoundImgs.length}.
Data:
${JSON.stringify(publicPayload, null, 2)}`,
    });

    for (const p of validLostImgs) parts.push(p);
    for (const p of validFoundImgs) parts.push(p);

    const response = await ai.models.generateContent({
      model: env.geminiModel,
      contents: [{ role: 'user', parts }],
      config: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    });

    const rawText = response.text?.trim() || '';
    const parsedJson = JSON.parse(rawText);
    const validated = geminiOutputSchema.parse(parsedJson);

    // Blend deterministic + AI score conservatively
    const combined = Number((det.score * 0.35 + validated.ai_score * 0.65).toFixed(3));

    const imageNote = hasBothImages
      ? validated.image_analysis_note
      : hasAnyImage
        ? `Only one side provided images (lost: ${validLostImgs.length}, found: ${validFoundImgs.length}). ${validated.image_analysis_note}`
        : 'No photographs were attached to either report; comparison is text and metadata only.';

    return {
      confidence_score: combined,
      deterministic_score: det.score,
      ai_score: validated.ai_score,
      scoring_mode: 'gemini_and_deterministic',
      model_used: env.geminiModel,
      explanation: {
        summary: validated.summary,
        similar_characteristics: validated.similar_characteristics,
        conflicting_characteristics: validated.conflicting_characteristics,
        uncertainty_indicators: [
          ...validated.uncertainty_indicators,
          'System estimate only — ownership requires private attribute verification.',
        ],
        time_compatibility: validated.time_compatibility,
        location_compatibility: validated.location_compatibility,
        image_analysis_note: imageNote,
      },
    };
  } catch (err) {
    console.warn(
      '[Gemini Matching Fallback]',
      err instanceof Error ? err.message : 'Unknown Gemini failure'
    );
    return {
      confidence_score: det.score,
      deterministic_score: det.score,
      ai_score: null,
      scoring_mode: 'deterministic_fallback',
      model_used: null,
      explanation: {
        ...det.explanation,
        uncertainty_indicators: [
          ...det.explanation.uncertainty_indicators,
          'Gemini AI call failed or returned invalid output; deterministic fallback used.',
        ],
      },
    };
  }
}

async function attachImagesToReports<T extends { id: string }>(
  reportType: 'lost' | 'found',
  reports: T[]
): Promise<Array<T & { images: ItemImage[] }>> {
  if (reports.length === 0) return [];
  const supabase = getServiceSupabase();
  const ids = reports.map((r) => r.id);
  const { data: imgs } = await supabase
    .from('item_images')
    .select('*')
    .eq('report_type', reportType)
    .in('report_id', ids);

  const byReport = new Map<string, ItemImage[]>();
  for (const img of (imgs ?? []) as ItemImage[]) {
    const arr = byReport.get(img.report_id) ?? [];
    arr.push(img);
    byReport.set(img.report_id, arr);
  }
  return reports.map((r) => ({ ...r, images: byReport.get(r.id) ?? [] }));
}

export async function runMatchingForReport(
  reportType: 'lost' | 'found',
  reportId: string
): Promise<MatchRecord[]> {
  const supabase = getServiceSupabase();

  const sourceTable = reportType === 'lost' ? 'lost_reports' : 'found_reports';
  const targetTable = reportType === 'lost' ? 'found_reports' : 'lost_reports';

  const { data: sourceRow, error: sourceErr } = await supabase
    .from(sourceTable)
    .select('*')
    .eq('id', reportId)
    .single();

  if (sourceErr || !sourceRow) return [];

  // Candidate pre-filtering: active reports, excluding same user's own reports
  const { data: candidates } = await supabase
    .from(targetTable)
    .select('*')
    .in('status', ['open', 'under_review', 'matched'])
    .neq('user_id', sourceRow.user_id)
    .order('created_at', { ascending: false })
    .limit(40);

  if (!candidates || candidates.length === 0) return [];

  const [sourceWithImgs] = await attachImagesToReports(reportType, [sourceRow]);
  const candidatesWithImgs = await attachImagesToReports(
    reportType === 'lost' ? 'found' : 'lost',
    candidates
  );

  // Pre-rank deterministically so we only call Gemini on plausible candidates (>= 0.25)
  const scoredCandidates = candidatesWithImgs
    .map((cand) => {
      const lost = (reportType === 'lost' ? sourceWithImgs : cand) as LostReport;
      const found = (reportType === 'found' ? sourceWithImgs : cand) as FoundReport;
      const det = computeDeterministicMatch(lost, found);
      return { lost, found, detScore: det.score };
    })
    .filter((item) => item.detScore >= 0.22)
    .sort((a, b) => b.detScore - a.detScore)
    .slice(0, 8);

  const savedMatches: MatchRecord[] = [];

  for (const item of scoredCandidates) {
    // Check existing match status so we don't overwrite verified/recovered/rejected workflow states
    const { data: existing } = await supabase
      .from('matches')
      .select('id, status')
      .eq('lost_report_id', item.lost.id)
      .eq('found_report_id', item.found.id)
      .maybeSingle();

    if (
      existing &&
      ['verified', 'recovery_in_progress', 'recovered', 'rejected'].includes(existing.status)
    ) {
      continue;
    }

    const evaluation = await evaluatePairWithAI(item.lost, item.found);
    if (evaluation.confidence_score < 0.25 && !existing) {
      continue;
    }

    const { data: upserted, error: upsertErr } = await supabase
      .from('matches')
      .upsert(
        {
          lost_report_id: item.lost.id,
          found_report_id: item.found.id,
          confidence_score: evaluation.confidence_score,
          deterministic_score: evaluation.deterministic_score,
          ai_score: evaluation.ai_score,
          scoring_mode: evaluation.scoring_mode,
          model_used: evaluation.model_used,
          explanation: evaluation.explanation,
          status: existing?.status ?? 'potential_match',
        },
        { onConflict: 'lost_report_id,found_report_id' }
      )
      .select('*')
      .single();

    if (!upsertErr && upserted) {
      savedMatches.push(upserted as MatchRecord);

      if (!existing && evaluation.confidence_score >= 0.4) {
        const pct = Math.round(evaluation.confidence_score * 100);
        await createNotification({
          user_id: item.lost.user_id,
          type: 'new_match',
          title: 'New Potential Match Found',
          body: `A found report matches "${item.lost.title}" with an estimated ${pct}% similarity score.`,
          link_path: `/matches/${upserted.id}`,
        });
        await createNotification({
          user_id: item.found.user_id,
          type: 'new_match',
          title: 'Potential Match for Found Item',
          body: `A lost report ("${item.lost.title}") matched your found report with an estimated ${pct}% similarity.`,
          link_path: `/matches/${upserted.id}`,
        });
      }
    }
  }

  return savedMatches;
}
