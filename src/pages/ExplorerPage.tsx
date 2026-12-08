import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  ITEM_CATEGORIES,
  MAX_IMAGE_SIZE_BYTES,
} from '@shared/constants';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { CategoryIllustration } from '../components/ui/CategoryIllustration';
import { CardGridSkeleton } from '../components/ui/Skeletons';
import { EmptyState } from '../components/ui/EmptyState';
import { PageTransition, StaggerGrid, StaggerItem } from '../components/ui/MotionPrimitives';
import {
  Calendar,
  Compass,
  EyeOff,
  Flag,
  Loader2,
  MapPin,
  ScanEye,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { FoundReport, LostReport, VisionAnalysisResult } from '@shared/types';

type ExplorerItem =
  | (LostReport & { report_type: 'lost'; similarity_score?: number })
  | (FoundReport & { report_type: 'found'; similarity_score?: number });

export function ExplorerPage() {
  const { session, profile } = useAuth();
  const navigate = useNavigate();

  const [items, setItems] = useState<ExplorerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState('');
  const [type, setType] = useState<'all' | 'lost' | 'found'>('all');
  const [category, setCategory] = useState('all');
  const [location, setLocation] = useState('');
  const [dateFrom, setDateFrom] = useState('');

  // Visual Search by Image state
  const [visualSearching, setVisualSearching] = useState(false);
  const [visualSummary, setVisualSummary] = useState<string | null>(null);
  const [visualError, setVisualError] = useState<string | null>(null);

  const [selected, setSelected] = useState<ExplorerItem | null>(null);
  const [myCounterReports, setMyCounterReports] = useState<Array<{ id: string; title: string }>>([]);
  const [chosenMyReportId, setChosenMyReportId] = useState('');
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    setVisualSummary(null);
    try {
      const params = new URLSearchParams();
      params.set('type', type);
      if (q.trim()) params.set('q', q.trim());
      if (category !== 'all') params.set('category', category);
      if (location.trim()) params.set('location', location.trim());
      if (dateFrom) params.set('dateFrom', dateFrom);

      const data = await apiRequest<ExplorerItem[]>(`/reports/explorer?${params.toString()}`);
      setItems(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reports.');
    } finally {
      setLoading(false);
    }
  }, [type, q, category, location, dateFrom]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const handleVisualSearchUpload = async (file: File | undefined) => {
    if (!file) return;
    setVisualError(null);
    if (
      !ALLOWED_IMAGE_MIME_TYPES.includes(
        file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
      )
    ) {
      setVisualError('Only JPEG, PNG, and WebP images are supported for visual search.');
      return;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setVisualError('Visual search image must be 5 MB or smaller.');
      return;
    }

    setVisualSearching(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const vision = await apiRequest<VisionAnalysisResult>('/vision/analyze', {
        method: 'POST',
        body: fd,
      });

      const hits = await apiRequest<
        Array<{ report_type: 'lost' | 'found'; similarity_score: number; report: ExplorerItem }>
      >('/vision/visual-search', {
        method: 'POST',
        body: JSON.stringify({
          category: vision.category,
          object_type: vision.object_type,
          main_colors: vision.main_colors,
          brand_or_model: vision.brand_or_model,
          public_summary: vision.public_summary,
          distinctive_characteristics: vision.distinctive_characteristics,
          report_type: type,
        }),
      });

      setItems(
        hits.map(
          (h) =>
            ({
              ...h.report,
              report_type: h.report_type,
              similarity_score: h.similarity_score,
            }) as ExplorerItem
        )
      );
      setVisualSummary(
        `Visual search for "${vision.object_type}" (${vision.category} · ${
          vision.main_colors[0] || 'Unknown color'
        })`
      );
    } catch (err) {
      setVisualError(err instanceof Error ? err.message : 'Visual search failed.');
    } finally {
      setVisualSearching(false);
    }
  };

  const openItemDetail = async (item: ExplorerItem) => {
    setSelected(item);
    setMatchError(null);
    setChosenMyReportId('');
    if (!session) return;
    try {
      const counterType = item.report_type === 'found' ? 'lost' : 'found';
      const mine = await apiRequest<Array<{ id: string; title: string }>>(
        `/reports/${counterType}?mine=true`
      );
      setMyCounterReports(mine);
      if (mine.length > 0) setChosenMyReportId(mine[0].id);
    } catch {
      setMyCounterReports([]);
    }
  };

  const handleFlagPotentialMatch = async () => {
    if (!selected || !chosenMyReportId) return;
    setMatchLoading(true);
    setMatchError(null);
    try {
      const payload =
        selected.report_type === 'found'
          ? { lost_report_id: chosenMyReportId, found_report_id: selected.id }
          : { lost_report_id: selected.id, found_report_id: chosenMyReportId };

      const match = await apiRequest<{ id: string }>('/matches/evaluate-pair', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSelected(null);
      navigate(`/matches/${match.id}`);
    } catch (err) {
      setMatchError(err instanceof Error ? err.message : 'Failed to evaluate match.');
    } finally {
      setMatchLoading(false);
    }
  };

  const handleReportSuspicious = async (item: ExplorerItem) => {
    if (!session) {
      navigate('/login');
      return;
    }
    const reason = window.prompt('Reason for reporting this post (min 3 chars):');
    if (!reason || reason.trim().length < 3) return;
    try {
      await apiRequest('/user-reports', {
        method: 'POST',
        body: JSON.stringify({
          target_type: item.report_type === 'lost' ? 'lost_report' : 'found_report',
          target_id: item.id,
          reason: reason.trim(),
        }),
      });
      window.alert('Report submitted for administrator review.');
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Could not submit report.');
    }
  };

  return (
    <PageTransition className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8 space-y-6">
      <div className="trace-dark-stage p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="pointer-events-none absolute inset-0 trace-grid-bg opacity-35" />
        <div
          className="pointer-events-none absolute -top-20 -right-12 h-56 w-56 rounded-full blur-[90px] opacity-25"
          style={{ background: '#8065FF' }}
        />

        <div className="relative space-y-1.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#27DCC0]">
            <ScanEye className="h-3.5 w-3.5" /> Public Discovery Index
          </span>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F7F7FC]">
            Discover Items
          </h1>
          <p className="text-sm text-[#B8BCD4] max-w-2xl">
            Search by keyword or upload a photo for Gemini Vision matching. Private attributes and unauthorized found photos remain locked.
          </p>
        </div>

        <div className="relative flex flex-wrap items-center gap-2.5">
          <label className="trace-btn-accent py-2.5 px-4 text-xs cursor-pointer">
            {visualSearching ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ScanEye className="h-4 w-4" />
            )}
            <span>{visualSearching ? 'Scanning Photo...' : 'Visual Search by Photo'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handleVisualSearchUpload(e.target.files?.[0])}
              className="sr-only"
              disabled={visualSearching}
            />
          </label>

          <div
            className="inline-flex rounded-xl p-1"
            style={{
              backgroundColor: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.12)',
            }}
          >
            {(
              [
                ['all', 'All'],
                ['lost', 'Lost'],
                ['found', 'Found'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setType(val)}
                className="rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                style={
                  type === val
                    ? { backgroundColor: '#8065FF', color: '#FFFFFF' }
                    : { color: '#B8BCD4' }
                }
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {visualError && (
        <div className="trace-card p-3.5 text-sm text-[var(--danger)] border-[var(--danger)]">
          {visualError}
        </div>
      )}

      {visualSummary && (
        <div
          className="trace-card p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{ backgroundColor: 'var(--surface-muted)' }}
        >
          <span className="font-semibold text-[var(--primary)] flex items-center gap-2">
            <Sparkles className="h-4 w-4" />
            {visualSummary}
          </span>
          <button
            type="button"
            onClick={fetchItems}
            className="font-semibold text-[var(--text)] hover:underline cursor-pointer"
          >
            Reset to All Reports
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <form
        onSubmit={(e: React.FormEvent) => {
          e.preventDefault();
          fetchItems();
        }}
        className="trace-card p-4 space-y-3"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-[var(--muted)]" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search keywords, brand, color, features..."
              className="trace-input pl-10"
            />
          </div>
          <div className="relative">
            <MapPin className="absolute left-3.5 top-3 h-4 w-4 text-[var(--muted)]" />
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location..."
              aria-label="Location filter"
              className="trace-input pl-10"
            />
          </div>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="From date"
            className="trace-input"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className="shrink-0 rounded-full px-3 py-1 text-xs font-medium border transition-colors cursor-pointer"
            style={
              category === 'all'
                ? {
                    backgroundColor: 'var(--surface-muted)',
                    borderColor: 'var(--primary)',
                    color: 'var(--primary)',
                  }
                : { borderColor: 'var(--border)', color: 'var(--muted)' }
            }
          >
            All Categories
          </button>
          {ITEM_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className="shrink-0 rounded-full px-3 py-1 text-xs font-medium border transition-colors cursor-pointer"
              style={
                category === c
                  ? {
                      backgroundColor: 'var(--surface-muted)',
                      borderColor: 'var(--primary)',
                      color: 'var(--primary)',
                    }
                  : { borderColor: 'var(--border)', color: 'var(--muted)' }
              }
            >
              {c}
            </button>
          ))}
        </div>
      </form>

      {loading ? (
        <CardGridSkeleton count={6} />
      ) : error ? (
        <div className="trace-card p-6 flex flex-wrap items-center justify-between gap-4 border-[var(--danger)]">
          <span className="text-sm text-[var(--danger)]">{error}</span>
          <button type="button" onClick={fetchItems} className="trace-btn-secondary text-xs">
            Retry Search
          </button>
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No matching reports found"
          description="Try broadening your search filters or upload a photo in AI Vision Lab."
          actionLabel="Clear Filters"
          onAction={() => {
            setQ('');
            setType('all');
            setCategory('all');
            setLocation('');
            setDateFrom('');
          }}
        />
      ) : (
        <StaggerGrid className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const isLost = item.report_type === 'lost';
            const loc = isLost ? item.last_seen_location : item.found_location;
            const date = isLost ? item.date_lost : item.date_found;
            const desc = isLost ? item.description : item.public_description;
            const thumb = item.images?.[0]?.public_url;

            return (
              <StaggerItem key={`${item.report_type}-${item.id}`}>
                <div className="trace-card trace-card-interactive overflow-hidden flex flex-col h-full">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={item.title}
                      className="h-44 w-full object-cover border-b"
                      style={{ borderColor: 'var(--border)' }}
                    />
                  ) : (
                    <CategoryIllustration category={item.category} />
                  )}

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide"
                            style={{
                              backgroundColor: isLost
                                ? 'color-mix(in srgb, var(--warning) 14%, transparent)'
                                : 'color-mix(in srgb, var(--accent) 14%, transparent)',
                              color: isLost ? 'var(--warning)' : 'var(--accent)',
                            }}
                          >
                            {item.report_type}
                          </span>
                          {item.similarity_score !== undefined && (
                            <span
                              className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                              style={{
                                backgroundColor: 'var(--surface-muted)',
                                color: 'var(--primary)',
                              }}
                            >
                              Est. {Math.round(item.similarity_score * 100)}%
                            </span>
                          )}
                        </div>
                        <StatusBadge status={item.status} />
                      </div>
                      <h2 className="font-heading text-base font-bold line-clamp-1">
                        {item.title}
                      </h2>
                      <p className="text-xs font-medium text-[var(--muted)]">
                        {item.category} · {item.color}
                      </p>
                      <p className="text-sm text-[var(--muted)] line-clamp-2 leading-relaxed">
                        {desc}
                      </p>
                    </div>

                    <div className="space-y-3 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
                      <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="h-3.5 w-3.5 shrink-0" /> {loc}
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <Calendar className="h-3.5 w-3.5" /> {date}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openItemDetail(item)}
                        className="trace-btn-secondary w-full py-2 text-xs font-semibold"
                      >
                        View Details
                      </button>
                    </div>
                  </div>
                </div>
              </StaggerItem>
            );
          })}
        </StaggerGrid>
      )}

      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            onClick={() => setSelected(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="trace-card max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span
                    className="text-xs font-bold uppercase tracking-wider"
                    style={{
                      color: selected.report_type === 'lost' ? 'var(--warning)' : 'var(--accent)',
                    }}
                  >
                    {selected.report_type} item report
                  </span>
                  <h2 className="font-heading text-xl font-bold mt-1">{selected.title}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="Close details"
                  className="p-1.5 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {selected.images && selected.images.length > 0 ? (
                <div className="grid grid-cols-2 gap-2.5">
                  {selected.images.map((img) => (
                    <img
                      key={img.id}
                      src={img.public_url || ''}
                      alt={selected.title}
                      className="h-36 w-full rounded-xl object-cover border"
                      style={{ borderColor: 'var(--border)' }}
                    />
                  ))}
                </div>
              ) : (
                <div
                  className="rounded-xl border p-4 flex items-center gap-3 text-xs text-[var(--muted)]"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
                >
                  <EyeOff className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                  <span>
                    {selected.report_type === 'found'
                      ? 'Found-item photographs and private verification attributes remain hidden until ownership verification is approved.'
                      : 'Original photographs are accessible only to the report owner, administrators, or matched participants.'}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
                  <p className="text-[11px] font-semibold uppercase text-[var(--muted)]">Category</p>
                  <p className="font-medium mt-0.5">{selected.category}</p>
                </div>
                <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
                  <p className="text-[11px] font-semibold uppercase text-[var(--muted)]">Colour</p>
                  <p className="font-medium mt-0.5">{selected.color}</p>
                </div>
                <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
                  <p className="text-[11px] font-semibold uppercase text-[var(--muted)]">Location</p>
                  <p className="font-medium mt-0.5">
                    {selected.report_type === 'lost'
                      ? selected.last_seen_location
                      : selected.found_location}
                  </p>
                </div>
                <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
                  <p className="text-[11px] font-semibold uppercase text-[var(--muted)]">Date</p>
                  <p className="font-medium mt-0.5">
                    {selected.report_type === 'lost' ? selected.date_lost : selected.date_found}
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase text-[var(--muted)]">
                  Public Description
                </p>
                <p className="text-sm leading-relaxed">
                  {selected.report_type === 'lost'
                    ? selected.description
                    : selected.public_description}
                </p>
              </div>

              {session && profile?.id !== selected.user_id && (
                <div className="border-t pt-4 space-y-3" style={{ borderColor: 'var(--border)' }}>
                  <h3 className="text-sm font-semibold flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-[var(--primary)]" />
                    Evaluate Potential Match
                  </h3>
                  {matchError && <p className="text-xs text-[var(--danger)]">{matchError}</p>}
                  {myCounterReports.length === 0 ? (
                    <p className="text-xs text-[var(--muted)]">
                      Create a{' '}
                      {selected.report_type === 'found' ? 'lost item report' : 'found item report'}{' '}
                      first so TRACE AI can evaluate and link this match.
                    </p>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={chosenMyReportId}
                        onChange={(e) => setChosenMyReportId(e.target.value)}
                        className="trace-input flex-1"
                      >
                        {myCounterReports.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleFlagPotentialMatch}
                        disabled={matchLoading}
                        className="trace-btn-primary shrink-0"
                      >
                        {matchLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                        Evaluate Match
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div
                className="flex items-center justify-between pt-2 border-t"
                style={{ borderColor: 'var(--border)' }}
              >
                <button
                  type="button"
                  onClick={() => handleReportSuspicious(selected)}
                  className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                >
                  <Flag className="h-3.5 w-3.5" /> Report suspicious post
                </button>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="trace-btn-secondary py-1.5 px-4 text-xs"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </PageTransition>
  );
}
