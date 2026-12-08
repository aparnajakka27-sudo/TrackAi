import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Bell,
  Compass,
  Edit3,
  FileSearch,
  FolderCheck,
  PackageCheck,
  PlusCircle,
  ScanEye,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { CategoryIllustration } from '../components/ui/CategoryIllustration';
import { DashboardSkeleton } from '../components/ui/Skeletons';
import { EmptyState } from '../components/ui/EmptyState';
import { PageTransition } from '../components/ui/MotionPrimitives';
import type { NotificationItem } from '@shared/types';

interface DashboardSummary {
  stats: {
    totalLostReports: number;
    totalFoundReports: number;
    potentialMatches: number;
    pendingVerifications: number;
    recoveredItems: number;
  };
  recentLost: Array<{
    id: string;
    title: string;
    status: string;
    category: string;
    last_seen_location: string;
    created_at: string;
  }>;
  recentFound: Array<{
    id: string;
    title: string;
    status: string;
    category: string;
    found_location: string;
    created_at: string;
  }>;
  recentMatches: Array<{
    id: string;
    confidence_score: number;
    status: string;
    created_at: string;
  }>;
  recentNotifications: NotificationItem[];
}

export function DashboardPage() {
  const { profile } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const loadSummary = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<DashboardSummary>('/reports/dashboard-summary');
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSummary();
  }, []);

  const handleDelete = async (type: 'lost' | 'found', id: string) => {
    if (!window.confirm(`Delete this ${type} report permanently?`)) return;
    try {
      await apiRequest(`/reports/${type}/${id}`, { method: 'DELETE' });
      await loadSummary();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <DashboardSkeleton />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="trace-card p-6 space-y-3">
          <h1 className="font-heading text-lg font-bold text-[var(--danger)]">
            Unable to load workspace overview
          </h1>
          <p className="text-sm text-[var(--muted)]">{error}</p>
          <button type="button" onClick={loadSummary} className="trace-btn-secondary">
            Retry
          </button>
        </div>
      </div>
    );
  }

  const stats = summary?.stats ?? {
    totalLostReports: 0,
    totalFoundReports: 0,
    potentialMatches: 0,
    pendingVerifications: 0,
    recoveredItems: 0,
  };

  const unreadNotifications = (summary?.recentNotifications ?? []).filter((n) => !n.is_read).length;
  const q = searchTerm.trim().toLowerCase();

  const combinedReports = [
    ...(summary?.recentLost ?? []).map((r) => ({
      ...r,
      type: 'lost' as const,
      location: r.last_seen_location,
    })),
    ...(summary?.recentFound ?? []).map((r) => ({
      ...r,
      type: 'found' as const,
      location: r.found_location,
    })),
  ]
    .filter(
      (r) =>
        !q ||
        r.title.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.location.toLowerCase().includes(q)
    )
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const firstName = profile?.full_name?.trim().split(' ')[0] || 'Investigator';

  return (
    <PageTransition className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8 space-y-7">
      {/* Editorial Greeting Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b pb-6" style={{ borderColor: 'var(--border)' }}>
        <div className="space-y-1.5">
          <span className="text-xs font-bold uppercase tracking-widest text-[var(--primary)]">
            Workspace Overview
          </span>
          <h1 className="font-heading text-3xl sm:text-4xl font-extrabold tracking-tight">
            Good to see you, {firstName}.
          </h1>
          <p className="text-sm text-[var(--muted)]">
            Track active investigations, AI visual matches, verifications, and item recoveries.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/vision-lab" className="trace-btn-primary py-2.5 px-4">
            <ScanEye className="h-4 w-4" /> AI Vision Lab
          </Link>
          <Link to="/report-lost" className="trace-btn-secondary py-2.5 px-4">
            <PlusCircle className="h-4 w-4 text-[var(--warning)]" /> Report Lost
          </Link>
          <Link to="/report-found" className="trace-btn-secondary py-2.5 px-4">
            <PlusCircle className="h-4 w-4 text-[var(--accent)]" /> Report Found
          </Link>
        </div>
      </div>

      {/* ASYMMETRIC ROW 1: Featured AI Discovery Stage (7 cols) + Case Ledger (5 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Featured AI Discovery (Midnight Stage) */}
        <div className="lg:col-span-7 trace-dark-stage trace-grid-bg rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6 border border-white/10 shadow-lg">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#27DCC0]">
                <Sparkles className="h-3.5 w-3.5" /> Featured AI Discovery
              </span>
              <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-[#F7F7FC]">
                {stats.potentialMatches > 0
                  ? `${stats.potentialMatches} active match investigation(s) ready`
                  : 'Scan an item photo to surface visual matches'}
              </h2>
            </div>
            <Link
              to="/matches"
              className="text-xs font-semibold text-[#B7A6FF] hover:text-white whitespace-nowrap"
            >
              All matches →
            </Link>
          </div>

          {(summary?.recentMatches ?? []).length === 0 ? (
            <div className="rounded-2xl border border-white/15 bg-white/5 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#F7F7FC]">
                  No automated matches detected yet
                </p>
                <p className="text-xs text-[#B7A6FF]/85">
                  Launch AI Vision Lab to extract visual features or browse Discover Items.
                </p>
              </div>
              <Link to="/explorer" className="trace-btn-primary shrink-0 py-2 px-4 text-xs">
                <Compass className="h-3.5 w-3.5" /> Discover
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {summary!.recentMatches.slice(0, 3).map((m) => {
                const pct = Math.round(m.confidence_score * 100);
                return (
                  <Link
                    key={m.id}
                    to={`/matches/${m.id}`}
                    className="block rounded-2xl border border-white/12 bg-white/6 p-4 hover:bg-white/10 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-semibold text-[#F7F7FC]">
                        Similarity Estimate: {pct}%
                      </span>
                      <StatusBadge status={m.status} />
                    </div>
                    <div className="mt-2.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.7 }}
                        className="h-full rounded-full"
                        style={{ background: 'linear-gradient(90deg, #8065FF, #27DCC0)' }}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Right 5 Cols: Varied Metric & Progress Summary */}
        <div className="lg:col-span-5 grid grid-cols-2 gap-4">
          <div className="trace-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
              <span>Lost Reports</span>
              <FileSearch className="h-4 w-4 text-[var(--warning)]" />
            </div>
            <p className="font-heading text-3xl font-extrabold mt-3">{stats.totalLostReports}</p>
          </div>
          <div className="trace-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
              <span>Found Reports</span>
              <FolderCheck className="h-4 w-4 text-[var(--accent)]" />
            </div>
            <p className="font-heading text-3xl font-extrabold mt-3">{stats.totalFoundReports}</p>
          </div>
          <div className="trace-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
              <span>Active Checks</span>
              <ShieldCheck className="h-4 w-4 text-[var(--primary)]" />
            </div>
            <p className="font-heading text-3xl font-extrabold mt-3">{stats.pendingVerifications}</p>
          </div>
          <div className="trace-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
              <span>Recoveries</span>
              <PackageCheck className="h-4 w-4 text-[var(--success)]" />
            </div>
            <p className="font-heading text-3xl font-extrabold mt-3">{stats.recoveredItems}</p>
          </div>
        </div>
      </div>

      {/* ASYMMETRIC ROW 2: Reports in Progress (8 cols) + Recent Activity Rail (4 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 trace-card p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-lg font-bold">Reports in Progress</h2>
              <p className="text-xs text-[var(--muted)]">
                Combined timeline of your lost and found cases.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--muted)]" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter reports..."
                className="trace-input pl-9 py-2 text-xs"
              />
            </div>
          </div>

          {combinedReports.length === 0 ? (
            <EmptyState
              icon={FileSearch}
              title="No reports yet"
              description="Report a lost or found belonging—or scan a photo in AI Vision Lab—to start an investigation."
              actionLabel="Report Lost Item"
              actionTo="/report-lost"
            />
          ) : (
            <div className="space-y-3">
              {combinedReports.map((r) => (
                <div
                  key={`${r.type}-${r.id}`}
                  className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[var(--surface-subtle)] transition-colors"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <CategoryIllustration category={r.category} variant="thumb" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full"
                          style={{
                            backgroundColor:
                              r.type === 'lost'
                                ? 'color-mix(in srgb, var(--warning) 14%, transparent)'
                                : 'color-mix(in srgb, var(--accent) 14%, transparent)',
                            color: r.type === 'lost' ? 'var(--warning)' : 'var(--accent)',
                          }}
                        >
                          {r.type}
                        </span>
                        <p className="font-heading text-sm font-bold truncate">{r.title}</p>
                      </div>
                      <p className="text-xs text-[var(--muted)] truncate mt-0.5">
                        {r.category} · {r.location}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <StatusBadge status={r.status} />
                    <Link
                      to={`/report-${r.type}/${r.id}/edit`}
                      className="p-1.5 rounded-lg text-[var(--primary)] hover:bg-[var(--surface-muted)]"
                      aria-label={`Edit ${r.title}`}
                    >
                      <Edit3 className="h-4 w-4" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDelete(r.type, r.id)}
                      className="p-1.5 rounded-lg text-[var(--danger)] hover:bg-[var(--surface-muted)] cursor-pointer"
                      aria-label={`Delete ${r.title}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Activity & Notifications Rail */}
        <div className="lg:col-span-4 trace-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-lg font-bold flex items-center gap-2">
              <Bell className="h-4 w-4 text-[var(--primary)]" />
              Activity ({unreadNotifications})
            </h2>
            <Link
              to="/notifications"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
            >
              History <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          {(summary?.recentNotifications ?? []).length === 0 ? (
            <p className="text-sm text-[var(--muted)] py-6 text-center">
              No recent notifications. Activity updates in real time.
            </p>
          ) : (
            <ul className="space-y-3">
              {summary!.recentNotifications.slice(0, 6).map((n) => (
                <li
                  key={n.id}
                  className="rounded-xl border p-3.5 text-xs space-y-1"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: n.is_read ? 'transparent' : 'var(--surface-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[var(--text)]">{n.title}</p>
                    {!n.is_read && (
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: 'var(--primary)' }}
                      />
                    )}
                  </div>
                  <p className="text-[var(--muted)] leading-relaxed">{n.body}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </PageTransition>
  );
}
