import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { ListSkeleton } from '../components/ui/Skeletons';
import { EmptyState } from '../components/ui/EmptyState';
import { PageTransition } from '../components/ui/MotionPrimitives';
import { Check, CheckCircle2, MapPin, PackageCheck } from 'lucide-react';
import type { RecoveryRecord } from '@shared/types';

interface RecoveryWithReports extends RecoveryRecord {
  lost_reports?: { id: string; title: string; category: string } | null;
  found_reports?: {
    id: string;
    title: string;
    custody_status: string;
    found_location: string;
  } | null;
}

export function RecoveriesPage() {
  const { profile } = useAuth();
  const [recoveries, setRecoveries] = useState<RecoveryWithReports[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scheduleInputs, setScheduleInputs] = useState<
    Record<string, { location: string; notes: string }>
  >({});

  const loadRecoveries = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<RecoveryWithReports[]>('/recoveries');
      setRecoveries(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load recoveries.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRecoveries();
  }, [loadRecoveries]);

  const handleSchedule = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    const input = scheduleInputs[id];
    if (!input?.location?.trim()) return;
    try {
      await apiRequest(`/recoveries/${id}/schedule`, {
        method: 'PATCH',
        body: JSON.stringify({
          handoff_location: input.location.trim(),
          handoff_notes: input.notes?.trim() || null,
        }),
      });
      await loadRecoveries();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update schedule.');
    }
  };

  const handleConfirm = async (id: string, action: 'confirm-handover' | 'confirm-receipt') => {
    try {
      await apiRequest(`/recoveries/${id}/${action}`, { method: 'POST' });
      await loadRecoveries();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Confirmation failed.');
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <ListSkeleton rows={3} />
      </div>
    );
  }

  return (
    <PageTransition className="mx-auto max-w-5xl px-4 py-7 sm:px-6 space-y-6">
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight">
          Recovery Tracking
        </h1>
        <p className="text-sm text-[var(--muted)] mt-1">
          Coordinate safe item return. Recovery completes only after both finder handover and owner receipt.
        </p>
      </div>

      {error && <div className="trace-card p-3.5 text-sm text-[var(--danger)]">{error}</div>}

      {recoveries.length === 0 ? (
        <EmptyState
          icon={PackageCheck}
          title="No active recoveries yet"
          description="Recovery records are created automatically once an ownership verification claim is approved."
          actionLabel="View AI Matches"
          actionTo="/matches"
        />
      ) : (
        <div className="space-y-5">
          {recoveries.map((rec) => {
            const isOwner = profile?.id === rec.owner_id;
            const isFinder = profile?.id === rec.finder_id;
            const input = scheduleInputs[rec.id] ?? {
              location: rec.handoff_location || '',
              notes: rec.handoff_notes || '',
            };

            const timelineSteps = [
              { label: 'Verified', done: true },
              { label: 'Handoff Planned', done: Boolean(rec.handoff_location) },
              { label: 'Finder Handover', done: Boolean(rec.finder_confirmed_at) },
              { label: 'Owner Receipt', done: Boolean(rec.owner_confirmed_at) },
              { label: 'Completed', done: rec.status === 'completed' },
            ];

            return (
              <div key={rec.id} className="trace-card p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-heading text-lg font-bold">
                      {rec.lost_reports?.title || rec.found_reports?.title || 'Verified Item'}
                    </h2>
                    <p className="text-xs text-[var(--muted)]">
                      Role: {isOwner ? 'Item Owner' : isFinder ? 'Finder' : 'Admin'}
                    </p>
                  </div>
                  <StatusBadge status={rec.status} />
                </div>

                {/* Recovery Timeline */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {timelineSteps.map((st) => (
                    <div
                      key={st.label}
                      className="rounded-xl border p-2.5 flex items-center gap-2 text-xs"
                      style={{
                        borderColor: st.done
                          ? 'color-mix(in srgb, var(--success) 40%, var(--border))'
                          : 'var(--border)',
                        backgroundColor: st.done
                          ? 'color-mix(in srgb, var(--success) 9%, transparent)'
                          : 'var(--surface-muted)',
                      }}
                    >
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white"
                        style={{
                          backgroundColor: st.done ? 'var(--success)' : 'var(--border)',
                        }}
                      >
                        <Check className="h-3 w-3" />
                      </span>
                      <span className="font-medium truncate">{st.label}</span>
                    </div>
                  ))}
                </div>

                {rec.status === 'completed' ? (
                  <div
                    className="rounded-xl p-4 flex items-center gap-2.5 text-sm font-semibold text-[var(--success)]"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--success) 12%, transparent)',
                    }}
                  >
                    <CheckCircle2 className="h-5 w-5 shrink-0" />
                    Recovery completed! Both handover and receipt were confirmed.
                  </div>
                ) : (
                  <>
                    {rec.handoff_location && (
                      <p className="text-sm flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-[var(--primary)] shrink-0" />
                        <span>
                          <strong>Planned Handoff:</strong> {rec.handoff_location}
                          {rec.handoff_notes ? ` — ${rec.handoff_notes}` : ''}
                        </span>
                      </p>
                    )}

                    <form
                      onSubmit={(e) => handleSchedule(e, rec.id)}
                      className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
                    >
                      <input
                        value={input.location}
                        onChange={(e) =>
                          setScheduleInputs((prev) => ({
                            ...prev,
                            [rec.id]: { ...input, location: e.target.value },
                          }))
                        }
                        placeholder="Safe public / security desk location"
                        className="trace-input"
                        required
                      />
                      <input
                        value={input.notes}
                        onChange={(e) =>
                          setScheduleInputs((prev) => ({
                            ...prev,
                            [rec.id]: { ...input, notes: e.target.value },
                          }))
                        }
                        placeholder="Date/time & handoff notes"
                        className="trace-input"
                      />
                      <button type="submit" className="trace-btn-secondary">
                        Save Handoff Plan
                      </button>
                    </form>

                    <div
                      className="flex flex-wrap gap-3 pt-3 border-t"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      {(isFinder || profile?.role === 'admin') && !rec.finder_confirmed_at && (
                        <button
                          type="button"
                          onClick={() => handleConfirm(rec.id, 'confirm-handover')}
                          className="trace-btn-primary"
                        >
                          Confirm Finder Handover
                        </button>
                      )}
                      {rec.finder_confirmed_at && (
                        <span className="text-xs text-[var(--success)] font-semibold self-center">
                          ✓ Finder confirmed handover
                        </span>
                      )}

                      {(isOwner || profile?.role === 'admin') && !rec.owner_confirmed_at && (
                        <button
                          type="button"
                          onClick={() => handleConfirm(rec.id, 'confirm-receipt')}
                          className="trace-btn-primary"
                        >
                          Confirm Owner Receipt
                        </button>
                      )}
                      {rec.owner_confirmed_at && (
                        <span className="text-xs text-[var(--success)] font-semibold self-center">
                          ✓ Owner confirmed receipt
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </PageTransition>
  );
}
