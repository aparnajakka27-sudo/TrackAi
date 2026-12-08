import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { ListSkeleton } from '../components/ui/Skeletons';
import { EmptyState } from '../components/ui/EmptyState';
import { PageTransition } from '../components/ui/MotionPrimitives';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import type { VerificationRequest } from '@shared/types';

export function VerificationsListPage() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<any[]>('/verifications/my')
      .then(setItems)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load verifications.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <ListSkeleton rows={3} />
      </div>
    );
  }

  return (
    <PageTransition className="mx-auto max-w-4xl px-4 py-7 sm:px-6 space-y-6">
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight">
          Ownership Verifications
        </h1>
        <p className="text-sm text-[var(--muted)] mt-1">
          Verify item ownership securely using private verification prompts.
        </p>
      </div>

      {error && <div className="trace-card p-4 text-sm text-[var(--danger)]">{error}</div>}

      {items.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No verification requests yet"
          description="When you claim a matched found item, your ownership verification session appears here."
          actionLabel="View AI Matches"
          actionTo="/matches"
        />
      ) : (
        <div className="space-y-3">
          {items.map((v) => (
            <Link
              key={v.id}
              to={`/verification/${v.id}`}
              className="trace-card trace-card-interactive p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <span className="font-heading text-base font-bold">
                    {v.found_reports?.title || 'Found Item Verification'}
                  </span>
                  <StatusBadge status={v.status} />
                </div>
                <p className="text-xs text-[var(--muted)]">
                  Attempts: {v.attempt_count} / {v.max_attempts} · Location:{' '}
                  {v.found_reports?.found_location || '—'}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--primary)]">
                Open Check <ArrowRight className="h-4 w-4" />
              </span>
            </Link>
          ))}
        </div>
      )}
    </PageTransition>
  );
}

export function VerificationPage() {
  const { id } = useParams();
  const { profile } = useAuth();

  const [vr, setVr] = useState<VerificationRequest | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const loadVerification = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await apiRequest<VerificationRequest>(`/verifications/${id}`);
      setVr(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load verification.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadVerification();
  }, [loadVerification]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vr) return;
    setSubmitting(true);
    setError(null);
    setResultMsg(null);

    try {
      const payload = {
        answers: (vr.questions ?? []).map((q) => ({
          question_id: q.id,
          answer: answers[q.id] || '',
        })),
      };

      const res = await apiRequest<{
        message: string;
        outcome: string;
      }>(`/verifications/${vr.id}/submit`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setResultMsg(res.message);
      await loadVerification();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <ListSkeleton rows={3} />
      </div>
    );
  }

  if (!vr) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="trace-card p-6 text-sm text-[var(--danger)]">
          {error || 'Verification request not found.'}
        </div>
      </div>
    );
  }

  const isClaimant = profile?.id === vr.claimant_id;
  const attemptsLeft = Math.max(0, vr.max_attempts - vr.attempt_count);
  const canSubmit =
    isClaimant &&
    attemptsLeft > 0 &&
    !['approved', 'locked', 'rejected'].includes(vr.status);

  const stages = [
    { label: 'Challenge Issued', done: true },
    { label: 'Answers Submitted', done: vr.attempt_count > 0 },
    {
      label:
        vr.status === 'escalated'
          ? 'Admin Review'
          : vr.status === 'rejected'
            ? 'Rejected'
            : 'Verified',
      done: ['approved', 'escalated', 'rejected'].includes(vr.status),
    },
  ];

  return (
    <PageTransition className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
      <div className="trace-dark-stage p-6 sm:p-7 flex flex-wrap items-center justify-between gap-4">
        <div className="pointer-events-none absolute inset-0 trace-grid-bg opacity-35" />
        <div className="relative">
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#27DCC0]">
            Privacy-First Identity Challenge
          </span>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold flex items-center gap-2.5 mt-1 text-[#F7F7FC]">
            <Lock className="h-5 w-5 text-[#B7A6FF]" />
            Ownership Verification
          </h1>
          <p className="text-sm text-[#B8BCD4] mt-1">
            Expected answers remain server-sealed and are never transmitted to the client.
          </p>
        </div>
        <div className="relative">
          <StatusBadge status={vr.status} />
        </div>
      </div>

      {/* Verification Progress */}
      <div className="trace-card p-5 space-y-4">
        <div className="grid grid-cols-3 gap-2">
          {stages.map((st, idx) => (
            <div key={st.label} className="space-y-1.5">
              <div
                className="h-1.5 rounded-full"
                style={{
                  backgroundColor: st.done ? 'var(--primary)' : 'var(--surface-muted)',
                }}
              />
              <p
                className="text-[11px] font-semibold"
                style={{ color: st.done ? 'var(--text)' : 'var(--muted)' }}
              >
                {idx + 1}. {st.label}
              </p>
            </div>
          ))}
        </div>

        <div
          className="flex items-center justify-between text-xs pt-3 border-t"
          style={{ borderColor: 'var(--border)' }}
        >
          <span>
            Attempts used: <strong>{vr.attempt_count}</strong> of {vr.max_attempts}
          </span>
          <span className="text-[var(--muted)]">{attemptsLeft} attempt(s) remaining</span>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border p-3.5 text-sm text-[var(--danger)] border-[var(--danger)]">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {resultMsg && (
        <div className="flex items-start gap-2 rounded-xl border p-3.5 text-sm border-[var(--primary)]">
          <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-[var(--primary)]" />
          <span>{resultMsg}</span>
        </div>
      )}

      {vr.status === 'approved' && (
        <div
          className="trace-card p-6 space-y-3 border-2"
          style={{ borderColor: 'color-mix(in srgb, var(--success) 45%, var(--border))' }}
        >
          <h2 className="font-heading text-lg font-bold text-[var(--success)] flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" /> Ownership Verified
          </h2>
          <p className="text-sm text-[var(--muted)]">
            Safe messaging and recovery coordination are now unlocked.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link to="/messages" className="trace-btn-primary">
              Open Safe Messages
            </Link>
            <Link to="/recoveries" className="trace-btn-secondary">
              Recovery Timeline
            </Link>
          </div>
        </div>
      )}

      {canSubmit && (
        <form onSubmit={handleSubmit} className="trace-card p-6 space-y-5">
          {(vr.questions ?? []).map((q, idx) => (
            <div
              key={q.id}
              className="rounded-xl border p-4 space-y-2"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-muted)' }}
            >
              <label htmlFor={`q-${q.id}`} className="block text-sm font-semibold">
                {idx + 1}. {q.question_prompt}
              </label>
              {q.hint && <p className="text-xs text-[var(--muted)]">Hint: {q.hint}</p>}
              <input
                id={`q-${q.id}`}
                required
                value={answers[q.id] || ''}
                onChange={(e) =>
                  setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                }
                className="trace-input"
                placeholder="Type your verification answer..."
              />
            </div>
          ))}

          <button type="submit" disabled={submitting} className="trace-btn-primary w-full py-2.5">
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Submit Verification Answers
          </button>
        </form>
      )}

      {(vr.attempts ?? []).length > 0 && (
        <div className="trace-card p-6 space-y-3">
          <h2 className="font-heading text-sm font-bold">Attempt History</h2>
          <ul className="space-y-2.5 text-xs">
            {vr.attempts!.map((a) => (
              <li
                key={a.id}
                className="rounded-xl border p-3.5 flex items-center justify-between gap-3"
                style={{ borderColor: 'var(--border)' }}
              >
                <div>
                  <span className="font-semibold">Attempt #{a.attempt_number}</span>
                  {a.notes && <p className="text-[var(--muted)] mt-0.5">{a.notes}</p>}
                </div>
                <StatusBadge status={a.outcome} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </PageTransition>
  );
}
