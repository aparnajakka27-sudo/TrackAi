import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  computeDeterministicMatch,
  computeColorSimilarity,
  computeTimeSimilarity,
  evaluatePairWithAI,
  haversineKm,
} from '../server/services/matchingEngine.js';
import type { FoundReport, LostReport } from '../shared/types.js';

const baseLost: LostReport = {
  id: '11111111-1111-4111-8111-111111111111',
  user_id: 'aaaa1111-1111-4111-8111-111111111111',
  title: 'Sony WH-1000XM5 Headphones',
  category: 'Electronics',
  description: 'Matte black Sony noise cancelling over-ear headphones inside gray travel case.',
  brand: 'Sony',
  color: 'Matte Black',
  distinctive_features: 'Small silver scratch near left earcup',
  last_seen_location: 'Engineering Library 3rd Floor',
  location_lat: 37.8719,
  location_lng: -122.2585,
  date_lost: '2026-12-05',
  approximate_time: '3:00 PM',
  preferred_contact_method: 'in_app_messaging',
  status: 'open',
  created_at: '2026-12-05T16:00:00Z',
  updated_at: '2026-12-05T16:00:00Z',
  images: [],
};

const baseFound: FoundReport = {
  id: '22222222-2222-4222-8222-222222222222',
  user_id: 'bbbb2222-2222-4222-8222-222222222222',
  title: 'Black Sony Over-Ear Headphones',
  category: 'Electronics',
  public_description: 'Found black Sony wireless headphones in a gray fabric case near study desks.',
  color: 'Black',
  appearance_notes: 'Slight wear on earcup',
  found_location: 'Engineering Library 3rd Floor',
  location_lat: 37.872,
  location_lng: -122.2586,
  date_found: '2026-12-05',
  approximate_time: '4:15 PM',
  custody_status: 'campus_security',
  safe_contact_preference: 'in_app_messaging',
  status: 'open',
  created_at: '2026-12-05T17:00:00Z',
  updated_at: '2026-12-05T17:00:00Z',
  images: [],
};

describe('Matching Engine', () => {
  const origGemini = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
  });

  afterEach(() => {
    if (origGemini) process.env.GEMINI_API_KEY = origGemini;
    else delete process.env.GEMINI_API_KEY;
    vi.restoreAllMocks();
  });

  it('scores strong lost/found matches highly deterministically with clear explanation', () => {
    const res = computeDeterministicMatch(baseLost, baseFound);
    expect(res.score).toBeGreaterThan(0.7);
    expect(res.explanation.similar_characteristics.some((s) => s.includes('Electronics'))).toBe(true);
    expect(res.explanation.conflicting_characteristics).toHaveLength(0);
    expect(res.explanation.uncertainty_indicators.some((u) => u.includes('similarity estimate'))).toBe(true);
  });

  it('detects category, color, and timeline conflicts when found precedes lost', () => {
    const mismatchedFound: FoundReport = {
      ...baseFound,
      category: 'Wallets & Cards',
      color: 'Bright Red',
      date_found: '2026-12-01',
      public_description: 'Red leather cardholder found outside gym.',
      found_location: 'Main Stadium Gate',
      location_lat: 37.95,
      location_lng: -122.35,
    };
    const res = computeDeterministicMatch(baseLost, mismatchedFound);
    expect(res.score).toBeLessThan(0.35);
    expect(res.explanation.conflicting_characteristics.length).toBeGreaterThanOrEqual(3);
  });

  it('recognizes color families and calculates Haversine proximity accurately', () => {
    expect(computeColorSimilarity('Navy', 'Royal Blue').score).toBe(0.75);
    expect(computeTimeSimilarity('2026-12-05', '2026-12-06').score).toBe(1);
    const km = haversineKm(37.8719, -122.2585, 37.872, -122.2586);
    expect(km).toBeLessThan(0.05);
  });

  it('uses deterministic_fallback transparently when GEMINI_API_KEY is not configured', async () => {
    const evaluation = await evaluatePairWithAI(baseLost, baseFound);
    expect(evaluation.scoring_mode).toBe('deterministic_fallback');
    expect(evaluation.ai_score).toBeNull();
    expect(evaluation.model_used).toBeNull();
    expect(evaluation.confidence_score).toBe(evaluation.deterministic_score);
  });
});
