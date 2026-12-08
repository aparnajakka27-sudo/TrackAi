import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loader2, ShieldAlert } from 'lucide-react';

export function ProtectedRoute({
  children,
  requireAdmin = false,
}: {
  children: React.ReactNode;
  requireAdmin?: boolean;
}) {
  const { session, profile, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-2 text-sm text-[var(--muted)]">
          <Loader2 className="h-5 w-5 animate-spin" />
          Checking session...
        </div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requireAdmin && profile?.role !== 'admin') {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="trace-card p-8 space-y-3">
          <ShieldAlert className="h-10 w-10 mx-auto" style={{ color: 'var(--warning)' }} />
          <h1 className="text-xl font-bold">Administrator Access Required</h1>
          <p className="text-sm text-[var(--muted)]">
            You do not have permission to access the TRACE AI administration panel.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
