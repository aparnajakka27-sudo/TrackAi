export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();

  let color = 'var(--muted)';
  let bg = 'var(--surface-muted)';

  if (['recovered', 'completed', 'approved', 'verified'].includes(normalized)) {
    color = 'var(--success)';
    bg = 'color-mix(in srgb, var(--success) 14%, transparent)';
  } else if (
    [
      'verification_pending',
      'escalated',
      'under_review',
      'submitted',
      'finder_confirmed',
      'owner_confirmed',
      'scheduled',
      'recovery_in_progress',
    ].includes(normalized)
  ) {
    color = 'var(--warning)';
    bg = 'color-mix(in srgb, var(--warning) 15%, transparent)';
  } else if (['potential_match', 'open', 'matched'].includes(normalized)) {
    color = 'var(--accent)';
    bg = 'color-mix(in srgb, var(--accent) 14%, transparent)';
  } else if (['rejected', 'locked', 'disputed', 'cancelled'].includes(normalized)) {
    color = 'var(--danger)';
    bg = 'color-mix(in srgb, var(--danger) 14%, transparent)';
  }

  const label = status
    .split('_')
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(' ');

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap"
      style={{ color, backgroundColor: bg }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
      {label}
    </span>
  );
}
