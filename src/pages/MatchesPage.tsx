import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { CategoryIllustration } from '../components/ui/CategoryIllustration';
import { ListSkeleton } from '../components/ui/Skeletons';
import { EmptyState } from '../components/ui/EmptyState';
import {
  ConfidenceRing,
  PageTransition,
  StaggerGrid,
  StaggerItem,
} from '../components/ui/MotionPrimitives';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  EyeOff,
  HelpCircle,
  Layers,
  Loader2,
  MapPin,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { MatchRecord } from '@shared/types';

export function MatchesListPage() {
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<MatchRecord[]>('/matches')
      .then(setMatches)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load matches.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <ListSkeleton rows={4} />
      </div>
    );
  }

  return (
    <PageTransition className="mx-auto max-w-6xl px-4 py-7 sm:px-6 space-y-6">
      <div>
        <span className="text-xs font-bold uppercase tracking-widest text-[var(--primary)]">
          Visual &amp; Evidence Matching
        </span>
        <h1 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
          AI Match Investigations
        </h1>
        <p className="text-sm text-[var(--muted)] mt-1">
          Actual backend similarity estimates—never fabricated scores or automatic ownership claims.
        </p>
      </div>

      {error && <div className="trace-card p-4 text-sm text-[var(--danger)]">{error}</div>}

      {matches.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No matches found yet"
          description="Submit a lost or found report, or run Visual Search in AI Vision Lab to evaluate candidate matches."
          actionLabel="Open AI Vision Lab"
          actionTo="/vision-lab"
        />
      ) : (
        <StaggerGrid className="space-y-4">
          {matches.map((m) => {
            const pct = Math.round(m.confidence_score * 100);
            return (
              <StaggerItem key={m.id}>
                <Link
                  to={`/matches/${m.id}`}
                  className="trace-card trace-card-interactive p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-5"
                >
                  <div className="space-y-2.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-heading text-base font-bold">
                        {m.lost_report?.title || 'Lost Item'} ↔{' '}
                        {m.found_report?.title || 'Found Item'}
                      </span>
                      <StatusBadge status={m.status} />
                    </div>
                    <p className="text-xs text-[var(--muted)]">
                      {m.scoring_mode === 'gemini_and_deterministic'
                        ? `Gemini (${m.model_used}) + Deterministic Scoring`
                        : 'Deterministic Scoring Fallback'}
                    </p>
                    <div className="max-w-sm space-y-1">
                      <div className="flex justify-between text-[11px] font-medium">
                        <span className="text-[var(--muted)]">Similarity Estimate</span>
                        <span className="font-bold text-[var(--primary)]">{pct}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.65 }}
                          className="h-full rounded-full"
                          style={{
                            background: 'linear-gradient(90deg, #8065FF, #27DCC0)',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--primary)] shrink-0">
                    Open Investigation <ArrowRight className="h-4 w-4" />
                  </span>
                </Link>
              </StaggerItem>
            );
          })}
        </StaggerGrid>
      )}
    </PageTransition>
  );
}

interface MatchDetail extends MatchRecord {
  verification_summary?: {
    id: string;
    status: string;
    attempt_count: number;
    max_attempts: number;
  } | null;
}

export function MatchDetailPage() {
  const { id } = useParams();
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [match, setMatch] = useState<MatchDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);

  useEffect(() => {
    if (!id) return;
    apiRequest<MatchDetail>(`/matches/${id}`)
      .then(setMatch)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load match.'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleStartVerification = async () => {
    if (!match) return;
    setClaiming(true);
    setError(null);
    try {
      const vr = await apiRequest<{ id: string }>('/verifications/request', {
        method: 'POST',
        body: JSON.stringify({ match_id: match.id }),
      });
      navigate(`/verification/${vr.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initiate verification.');
    } finally {
      setClaiming(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <ListSkeleton rows={3} />
      </div>
    );
  }

  if (error || !match) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="trace-card p-6 text-sm text-[var(--danger)]">
          {error || 'Match not found.'}
        </div>
      </div>
    );
  }

  const isLostOwner = profile?.id === match.lost_report?.user_id;
  const exp = match.explanation;
  const lostImg = match.lost_report?.images?.[0]?.public_url;
  const foundImg = match.found_report?.images?.[0]?.public_url;
  const categoryMatch = match.lost_report?.category === match.found_report?.category;

  return (
    <PageTransition className="mx-auto max-w-7xl px-4 py-7 sm:px-6 space-y-7">
      {/* DARK FORENSIC VISUAL COMPARISON STAGE */}
      <div className="trace-dark-stage trace-grid-bg rounded-3xl border border-white/10 p-6 sm:p-8 space-y-6 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-bold uppercase tracking-widest text-[#27DCC0]">
                Forensic Match Comparison
              </span>
              <StatusBadge status={match.status} />
            </div>
            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#F7F7FC]">
              {match.lost_report?.title} ↔ {match.found_report?.title}
            </h1>
            <p className="text-xs text-[#B7A6FF]">
              Deterministic: {Math.round(match.deterministic_score * 100)}%
              {match.ai_score !== null && match.ai_score !== undefined
                ? ` · AI Reasoning: ${Math.round(match.ai_score * 100)}%`
                : ''}{' '}
              ·{' '}
              {match.scoring_mode === 'gemini_and_deterministic'
                ? `Gemini (${match.model_used})`
                : 'Deterministic Fallback'}
            </p>
          </div>

          {isLostOwner && (
            <div className="shrink-0">
              {match.verification_summary ? (
                <Link
                  to={`/verification/${match.verification_summary.id}`}
                  className="trace-btn-primary"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Verification ({match.verification_summary.status})
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={handleStartVerification}
                  disabled={claiming}
                  className="trace-btn-primary"
                >
                  {claiming && <Loader2 className="h-4 w-4 animate-spin" />}
                  <ShieldCheck className="h-4 w-4" />
                  Claim &amp; Verify Ownership
                </button>
              )}
            </div>
          )}
        </div>

        {/* Side-by-Side Images + Animated Connecting Bridge */}
        <div className="grid grid-cols-1 lg:grid-cols-11 gap-5 items-center">
          {/* Left: Lost Image Frame */}
          <div className="lg:col-span-4 rounded-2xl border border-white/15 bg-[#161936] overflow-hidden">
            {lostImg ? (
              <img
                src={lostImg}
                alt={match.lost_report?.title || 'Lost item'}
                className="h-56 w-full object-cover"
              />
            ) : (
              <CategoryIllustration category={match.lost_report?.category || 'Other'} />
            )}
            <div className="p-4 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#E8A23B]">
                Lost Specimen
              </span>
              <p className="font-heading text-sm font-bold text-[#F7F7FC]">
                {match.lost_report?.title}
              </p>
              <p className="text-xs text-[#8589A5]">
                {match.lost_report?.last_seen_location} · {match.lost_report?.date_lost}
              </p>
            </div>
          </div>

          {/* Center: Animated Match Connection Bridge */}
          <div className="lg:col-span-3 flex flex-col items-center justify-center py-2 space-y-3">
            <ConfidenceRing score={match.confidence_score} size={108} label="System Similarity Est." />
            <div className="w-full flex items-center justify-center">
              <svg viewBox="0 0 180 24" className="w-40 h-6" aria-hidden="true">
                <defs>
                  <linearGradient id="matchBridge" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#8065FF" />
                    <stop offset="100%" stopColor="#27DCC0" />
                  </linearGradient>
                </defs>
                <motion.line
                  x1="6"
                  y1="12"
                  x2="174"
                  y2="12"
                  stroke="url(#matchBridge)"
                  strokeWidth="2.5"
                  strokeDasharray="6 6"
                  animate={{ strokeDashoffset: [0, -24] }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
                />
                <circle cx="6" cy="12" r="4" fill="#8065FF" />
                <circle cx="174" cy="12" r="4" fill="#27DCC0" />
              </svg>
            </div>
            <p className="text-[11px] text-center text-[#B7A6FF]/85">
              Estimate only — ownership requires verification
            </p>
          </div>

          {/* Right: Found Image Frame (Protected until approved) */}
          <div className="lg:col-span-4 rounded-2xl border border-white/15 bg-[#161936] overflow-hidden">
            {foundImg ? (
              <img
                src={foundImg}
                alt={match.found_report?.title || 'Found item'}
                className="h-56 w-full object-cover"
              />
            ) : (
              <div className="flex h-56 w-full flex-col items-center justify-center gap-2 bg-[#111329] px-6 text-center">
                <EyeOff className="h-7 w-7 text-[#27DCC0]" />
                <p className="text-xs font-bold text-[#F7F7FC]">
                  Found-Item Photo Vault Locked
                </p>
                <p className="text-[11px] text-[#8589A5]">
                  Authorized signed URL unlocks after ownership verification is approved.
                </p>
              </div>
            )}
            <div className="p-4 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#27DCC0]">
                Found Specimen
              </span>
              <p className="font-heading text-sm font-bold text-[#F7F7FC]">
                {match.found_report?.title}
              </p>
              <p className="text-xs text-[#8589A5]">
                {match.found_report?.found_location} · {match.found_report?.date_found}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* EDITORIAL INVESTIGATION BREAKDOWN (7-col narrative + 5-col evidence rail) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 trace-card p-6 sm:p-7 space-y-6">
          <div className="space-y-2">
            <h2 className="font-heading text-lg font-bold flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[var(--primary)]" />
              Explainable AI Summary
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text)]">{exp?.summary}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border p-3.5 space-y-1" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-1.5 font-semibold text-[var(--primary)]">
                <Layers className="h-4 w-4" /> Category
              </div>
              <p className="text-[var(--muted)]">
                {categoryMatch
                  ? `Exact (${match.lost_report?.category})`
                  : `${match.lost_report?.category} vs ${match.found_report?.category}`}
              </p>
            </div>
            <div className="rounded-xl border p-3.5 space-y-1" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-1.5 font-semibold text-[var(--accent)]">
                <MapPin className="h-4 w-4" /> Location
              </div>
              <p className="text-[var(--muted)]">{exp?.location_compatibility}</p>
            </div>
            <div className="rounded-xl border p-3.5 space-y-1" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-1.5 font-semibold text-[var(--warning)]">
                <Clock className="h-4 w-4" /> Timeline
              </div>
              <p className="text-[var(--muted)]">{exp?.time_compatibility}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t text-xs" style={{ borderColor: 'var(--border)' }}>
            <div>
              <p className="font-semibold text-[var(--muted)] uppercase mb-1">Lost Description</p>
              <p className="text-sm leading-relaxed">{match.lost_report?.description}</p>
            </div>
            <div>
              <p className="font-semibold text-[var(--muted)] uppercase mb-1">Found Public Summary</p>
              <p className="text-sm leading-relaxed">{match.found_report?.public_description}</p>
            </div>
          </div>

          <p className="text-xs text-[var(--muted)] border-t pt-3" style={{ borderColor: 'var(--border)' }}>
            <strong>Image Comparison Note:</strong> {exp?.image_analysis_note}
          </p>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="trace-card p-5 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 text-[var(--success)]">
              <CheckCircle2 className="h-4 w-4" /> Matching Attributes
            </h3>
            <ul className="space-y-1.5 text-xs text-[var(--muted)] list-disc pl-4">
              {(exp?.similar_characteristics ?? []).length === 0 ? (
                <li>None highlighted</li>
              ) : (
                exp.similar_characteristics.map((item, i) => <li key={i}>{item}</li>)
              )}
            </ul>
          </div>

          <div className="trace-card p-5 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 text-[var(--warning)]">
              <AlertTriangle className="h-4 w-4" /> Conflicting Attributes
            </h3>
            <ul className="space-y-1.5 text-xs text-[var(--muted)] list-disc pl-4">
              {(exp?.conflicting_characteristics ?? []).length === 0 ? (
                <li>No major conflicts detected</li>
              ) : (
                exp.conflicting_characteristics.map((item, i) => <li key={i}>{item}</li>)
              )}
            </ul>
          </div>

          <div className="trace-card p-5 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 text-[var(--primary)]">
              <HelpCircle className="h-4 w-4" /> Uncertainty Indicators
            </h3>
            <ul className="space-y-1.5 text-xs text-[var(--muted)] list-disc pl-4">
              {(exp?.uncertainty_indicators ?? []).map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
