import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Edit3,
  FileSearch,
  FolderCheck,
  Loader2,
  MapPin,
  PlusCircle,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { StatusBadge } from '../components/StatusBadge';
import { CategoryIllustration } from '../components/ui/CategoryIllustration';
import { CardGridSkeleton } from '../components/ui/Skeletons';
import { EmptyState } from '../components/ui/EmptyState';
import { PageTransition, StaggerGrid, StaggerItem } from '../components/ui/MotionPrimitives';
import type { FoundReport, LostReport } from '@shared/types';

export function MyReportsPage({ mode = 'lost' }: { mode?: 'lost' | 'found' | 'all' }) {
  const [activeTab, setActiveTab] = useState<'lost' | 'found'>(
    mode === 'found' ? 'found' : 'lost'
  );
  const [reports, setReports] = useState<Array<LostReport | FoundReport>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [matchingId, setMatchingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (mode === 'lost' || mode === 'found') {
      setActiveTab(mode);
    }
  }, [mode]);

  const isLost = activeTab === 'lost';

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<Array<LostReport | FoundReport>>(
        `/reports/${activeTab}?mine=true`
      );
      setReports(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reports.');
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async (id: string) => {
    if (!window.confirm(`Delete this ${activeTab} report permanently?`)) return;
    try {
      await apiRequest(`/reports/${activeTab}/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete report.');
    }
  };

  const handleReEvaluate = async (id: string) => {
    setMatchingId(id);
    setNotice(null);
    try {
      const matches = await apiRequest<unknown[]>(`/matches/evaluate/${activeTab}/${id}`, {
        method: 'POST',
      });
      setNotice(`AI matching re-evaluated: ${matches.length} candidate match(es) updated.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not run matching.');
    } finally {
      setMatchingId(null);
    }
  };

  return (
    <PageTransition className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight">
            My Reports
          </h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            Manage your lost and found reports, photos, and AI match evaluations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="inline-flex rounded-xl border p-1"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            {(['lost', 'found'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setActiveTab(t)}
                className="rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize cursor-pointer transition-colors"
                style={
                  activeTab === t
                    ? { backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }
                    : { color: 'var(--muted)' }
                }
              >
                {t} Reports
              </button>
            ))}
          </div>
          <Link
            to={isLost ? '/report-lost' : '/report-found'}
            className="trace-btn-primary"
          >
            <PlusCircle className="h-4 w-4" />
            {isLost ? 'Report Lost' : 'Report Found'}
          </Link>
        </div>
      </div>

      {notice && (
        <div
          className="rounded-xl border p-3.5 text-sm font-medium text-[var(--success)]"
          style={{
            borderColor: 'color-mix(in srgb, var(--success) 35%, var(--border))',
            backgroundColor: 'color-mix(in srgb, var(--success) 10%, var(--surface))',
          }}
        >
          {notice}
        </div>
      )}
      {error && <div className="trace-card p-4 text-sm text-[var(--danger)]">{error}</div>}

      {loading ? (
        <CardGridSkeleton count={3} />
      ) : reports.length === 0 ? (
        <EmptyState
          icon={isLost ? FileSearch : FolderCheck}
          title={isLost ? 'No lost reports yet' : 'No found reports yet'}
          description={
            isLost
              ? 'Submit a lost item report with details and optional photos so TRACE AI can match it.'
              : 'Submit a found item report with private verification questions to help return an item safely.'
          }
          actionLabel={isLost ? 'Report Lost Item' : 'Report Found Item'}
          actionTo={isLost ? '/report-lost' : '/report-found'}
        />
      ) : (
        <StaggerGrid className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {reports.map((r) => {
            const thumb = r.images?.[0]?.public_url;
            const loc = isLost
              ? (r as LostReport).last_seen_location
              : (r as FoundReport).found_location;
            const date = isLost ? (r as LostReport).date_lost : (r as FoundReport).date_found;
            const desc = isLost
              ? (r as LostReport).description
              : (r as FoundReport).public_description;

            return (
              <StaggerItem key={r.id}>
                <div className="trace-card trace-card-interactive overflow-hidden flex flex-col h-full">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={r.title}
                      className="h-44 w-full object-cover border-b"
                      style={{ borderColor: 'var(--border)' }}
                    />
                  ) : (
                    <CategoryIllustration category={r.category} />
                  )}
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[var(--muted)]">
                          {r.category} · {r.color}
                        </span>
                        <StatusBadge status={r.status} />
                      </div>
                      <h2 className="font-heading text-base font-bold line-clamp-1">{r.title}</h2>
                      <p className="text-sm text-[var(--muted)] line-clamp-2">{desc}</p>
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

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-3 text-xs">
                          <Link
                            to={`/report-${activeTab}/${r.id}/edit`}
                            className="inline-flex items-center gap-1 font-semibold text-[var(--primary)] hover:underline"
                          >
                            <Edit3 className="h-3.5 w-3.5" /> Edit
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleDelete(r.id)}
                            className="inline-flex items-center gap-1 font-semibold text-[var(--danger)] hover:underline cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleReEvaluate(r.id)}
                          disabled={matchingId === r.id}
                          className="trace-btn-secondary py-1.5 px-3 text-xs"
                        >
                          {matchingId === r.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                          )}
                          Scan AI
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </StaggerItem>
            );
          })}
        </StaggerGrid>
      )}
    </PageTransition>
  );
}
