import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  actionTo,
  onAction,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  actionTo?: string;
  onAction?: () => void;
}) {
  return (
    <div className="trace-card px-6 py-14 text-center max-w-xl mx-auto space-y-4">
      <div
        className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--primary) 10%, var(--surface))',
          borderColor: 'color-mix(in srgb, var(--primary) 22%, var(--border))',
          color: 'var(--primary)',
        }}
      >
        <Icon className="h-6 w-6" />
      </div>
      <div className="space-y-1.5">
        <h3 className="font-heading text-lg font-bold text-[var(--text)]">{title}</h3>
        <p className="text-sm text-[var(--muted)] max-w-md mx-auto leading-relaxed">
          {description}
        </p>
      </div>
      {actionLabel && actionTo && (
        <div className="pt-1">
          <Link to={actionTo} className="trace-btn-primary">
            {actionLabel}
          </Link>
        </div>
      )}
      {actionLabel && onAction && !actionTo && (
        <div className="pt-1">
          <button type="button" onClick={onAction} className="trace-btn-primary">
            {actionLabel}
          </button>
        </div>
      )}
    </div>
  );
}
