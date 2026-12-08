import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { StatusBadge } from '../components/StatusBadge';
import { DashboardSkeleton } from '../components/ui/Skeletons';
import { PageTransition } from '../components/ui/MotionPrimitives';
import { ShieldCheck } from 'lucide-react';
import type { AdminAuditLog, Profile, UserReport } from '@shared/types';

interface AdminOverview {
  usersCount: number;
  lostCount: number;
  foundCount: number;
  matchesCount: number;
  pendingVerificationsCount: number;
  completedRecoveriesCount: number;
  openUserReportsCount: number;
}

type AdminTab =
  | 'overview'
  | 'verifications'
  | 'users'
  | 'reports'
  | 'duplicates'
  | 'moderation'
  | 'audit';

export function AdminPage() {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<Profile[]>([]);
  const [verifications, setVerifications] = useState<any[]>([]);
  const [reportsData, setReportsData] = useState<{ lost: any[]; found: any[] }>({
    lost: [],
    found: [],
  });
  const [duplicates, setDuplicates] = useState<any[]>([]);
  const [userReports, setUserReports] = useState<UserReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, us, vr, rp, dup, ur, al] = await Promise.all([
        apiRequest<AdminOverview>('/admin/overview'),
        apiRequest<Profile[]>('/admin/users'),
        apiRequest<any[]>('/admin/verifications'),
        apiRequest<{ lost: any[]; found: any[] }>('/admin/reports'),
        apiRequest<any[]>('/admin/duplicates'),
        apiRequest<UserReport[]>('/admin/user-reports'),
        apiRequest<AdminAuditLog[]>('/admin/audit-logs'),
      ]);
      setOverview(ov);
      setUsers(us);
      setVerifications(vr);
      setReportsData(rp);
      setDuplicates(dup);
      setUserReports(ur);
      setAuditLogs(al);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin console.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const decideVerification = async (id: string, decision: 'approved' | 'rejected') => {
    const notes = window.prompt(`Enter administrator review notes for ${decision}:`);
    if (!notes || notes.trim().length < 3) return;
    await apiRequest(`/admin/verifications/${id}/decide`, {
      method: 'POST',
      body: JSON.stringify({ decision, reviewer_notes: notes.trim() }),
    });
    await loadAll();
  };

  const toggleSuspend = async (u: Profile) => {
    await apiRequest(`/admin/users/${u.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_suspended: !u.is_suspended }),
    });
    await loadAll();
  };

  const updateAbuseReport = async (id: string, status: UserReport['status']) => {
    await apiRequest(`/admin/user-reports/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadAll();
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <DashboardSkeleton />
      </div>
    );
  }

  return (
    <PageTransition className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8 space-y-6">
      <div className="trace-dark-stage p-6 sm:p-7 flex items-center gap-4">
        <div className="pointer-events-none absolute inset-0 trace-grid-bg opacity-35" />
        <div
          className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
          style={{
            backgroundColor: 'rgba(128,101,255,0.2)',
            border: '1px solid rgba(183,166,255,0.35)',
            color: '#27DCC0',
          }}
        >
          <ShieldCheck className="h-6 w-6" />
        </div>
        <div className="relative">
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#B7A6FF]">
            Governance &amp; Audit Intelligence
          </span>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#F7F7FC] mt-0.5">
            Admin Console
          </h1>
          <p className="text-sm text-[#B8BCD4]">
            Verification review queue, user moderation, duplicate checks, and security audit logs.
          </p>
        </div>
      </div>

      {error && <div className="trace-card p-3.5 text-sm text-[var(--danger)]">{error}</div>}

      <div className="flex flex-wrap gap-2 border-b pb-3" style={{ borderColor: 'var(--border)' }}>
        {(
          [
            ['overview', 'Analytics'],
            ['verifications', `Verifications (${verifications.length})`],
            ['users', `Users (${users.length})`],
            ['reports', 'Reports'],
            ['duplicates', `Duplicates (${duplicates.length})`],
            ['moderation', `Moderation (${userReports.length})`],
            ['audit', 'Audit Logs'],
          ] as Array<[AdminTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
            style={
              tab === key
                ? { backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }
                : { color: 'var(--muted)' }
            }
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && overview && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            ['Total Users', overview.usersCount],
            ['Lost Reports', overview.lostCount],
            ['Found Reports', overview.foundCount],
            ['AI Matches', overview.matchesCount],
            ['Pending Verifications', overview.pendingVerificationsCount],
            ['Completed Recoveries', overview.completedRecoveriesCount],
            ['Open Abuse Reports', overview.openUserReportsCount],
          ].map(([label, val]) => (
            <div key={String(label)} className="trace-card p-5 space-y-1">
              <p className="text-xs font-medium text-[var(--muted)]">{label}</p>
              <p className="font-heading text-3xl font-extrabold">{val}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'verifications' && (
        <div className="space-y-4">
          {verifications.length === 0 ? (
            <div className="trace-card p-8 text-center text-sm text-[var(--muted)]">
              No verification requests in queue.
            </div>
          ) : (
            verifications.map((v) => (
              <div key={v.id} className="trace-card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-heading font-bold">
                      {v.found_reports?.title || 'Found Item'} (Claim:{' '}
                      {v.lost_reports?.title || 'Direct'})
                    </h2>
                    <p className="text-xs text-[var(--muted)]">
                      Attempts: {v.attempt_count}/{v.max_attempts} · Latest Score:{' '}
                      {v.latest_score !== null && v.latest_score !== undefined
                        ? `${Math.round(v.latest_score * 100)}%`
                        : 'N/A'}
                    </p>
                  </div>
                  <StatusBadge status={v.status} />
                </div>

                {v.found_private_attributes?.length > 0 && (
                  <div
                    className="rounded-xl p-3.5 text-xs space-y-1"
                    style={{ backgroundColor: 'var(--surface-muted)' }}
                  >
                    <p className="font-semibold">Expected Private Attributes (Admin-Only View):</p>
                    {v.found_private_attributes.map((a: any) => (
                      <p key={a.id}>
                        <strong>{a.question_prompt}:</strong> {a.expected_answer}
                      </p>
                    ))}
                  </div>
                )}

                {v.verification_attempts?.length > 0 && (
                  <div className="text-xs space-y-1">
                    <p className="font-semibold">Claimant Submissions:</p>
                    {v.verification_attempts.map((att: any) => (
                      <p key={att.id} className="text-[var(--muted)]">
                        Attempt #{att.attempt_number}: {JSON.stringify(att.submitted_answers)} (Score:{' '}
                        {Math.round(att.match_ratio * 100)}%)
                      </p>
                    ))}
                  </div>
                )}

                {['pending', 'submitted', 'escalated', 'locked'].includes(v.status) && (
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => decideVerification(v.id, 'approved')}
                      className="trace-btn-primary text-xs"
                    >
                      Approve Ownership
                    </button>
                    <button
                      type="button"
                      onClick={() => decideVerification(v.id, 'rejected')}
                      className="trace-btn-secondary text-xs text-[var(--danger)]"
                    >
                      Reject Claim
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'users' && (
        <div className="trace-card overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead
              className="border-b text-xs text-[var(--muted)]"
              style={{ borderColor: 'var(--border)' }}
            >
              <tr>
                <th className="p-3.5">Name</th>
                <th className="p-3.5">Email</th>
                <th className="p-3.5">Role</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b" style={{ borderColor: 'var(--border)' }}>
                  <td className="p-3.5 font-medium">{u.full_name || '—'}</td>
                  <td className="p-3.5">{u.email}</td>
                  <td className="p-3.5 uppercase text-xs font-bold">{u.role}</td>
                  <td className="p-3.5">
                    <StatusBadge status={u.is_suspended ? 'locked' : 'open'} />
                  </td>
                  <td className="p-3.5">
                    <button
                      type="button"
                      onClick={() => toggleSuspend(u)}
                      className="text-xs font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                    >
                      {u.is_suspended ? 'Unsuspend' : 'Suspend'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'reports' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="trace-card p-5 space-y-3">
            <h2 className="font-heading font-bold">Lost Reports ({reportsData.lost.length})</h2>
            <ul className="space-y-2 text-xs">
              {reportsData.lost.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center justify-between border-b pb-2"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <span>
                    {r.title} ({r.category})
                  </span>
                  <StatusBadge status={r.status} />
                </li>
              ))}
            </ul>
          </div>
          <div className="trace-card p-5 space-y-3">
            <h2 className="font-heading font-bold">Found Reports ({reportsData.found.length})</h2>
            <ul className="space-y-2 text-xs">
              {reportsData.found.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center justify-between border-b pb-2"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <span>
                    {r.title} ({r.category})
                  </span>
                  <StatusBadge status={r.status} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === 'duplicates' && (
        <div className="trace-card p-6 space-y-3">
          <h2 className="font-heading font-bold">Potential Duplicate Report Groups</h2>
          {duplicates.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">No duplicate report groups detected.</p>
          ) : (
            duplicates.map((g, idx) => (
              <div
                key={idx}
                className="rounded-xl border p-3.5 text-xs"
                style={{ borderColor: 'var(--border)' }}
              >
                <p className="font-semibold uppercase">
                  {g.type} duplicate group ({g.items.length} reports)
                </p>
                {g.items.map((item: any) => (
                  <p key={item.id} className="text-[var(--muted)]">
                    {item.title} — {item.id}
                  </p>
                ))}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'moderation' && (
        <div className="space-y-3">
          {userReports.length === 0 ? (
            <div className="trace-card p-8 text-center text-sm text-[var(--muted)]">
              No abuse or moderation reports filed.
            </div>
          ) : (
            userReports.map((ur) => (
              <div
                key={ur.id}
                className="trace-card p-4 flex flex-wrap items-center justify-between gap-3 text-sm"
              >
                <div>
                  <p className="font-semibold">
                    {ur.target_type} · {ur.reason}
                  </p>
                  <p className="text-xs text-[var(--muted)]">Target ID: {ur.target_id}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={ur.status} />
                  <button
                    type="button"
                    onClick={() => updateAbuseReport(ur.id, 'resolved')}
                    className="trace-btn-secondary py-1 px-2.5 text-xs"
                  >
                    Resolve
                  </button>
                  <button
                    type="button"
                    onClick={() => updateAbuseReport(ur.id, 'dismissed')}
                    className="trace-btn-secondary py-1 px-2.5 text-xs"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="trace-card overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead
              className="border-b text-[var(--muted)]"
              style={{ borderColor: 'var(--border)' }}
            >
              <tr>
                <th className="p-3.5">Time</th>
                <th className="p-3.5">Action</th>
                <th className="p-3.5">Target</th>
                <th className="p-3.5">Metadata</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map((log) => (
                <tr key={log.id} className="border-b" style={{ borderColor: 'var(--border)' }}>
                  <td className="p-3.5 whitespace-nowrap">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td className="p-3.5 font-semibold">{log.action}</td>
                  <td className="p-3.5">
                    {log.target_type}: {log.target_id}
                  </td>
                  <td className="p-3.5 font-mono">{JSON.stringify(log.metadata)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PageTransition>
  );
}
