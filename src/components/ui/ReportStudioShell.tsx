import React from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, Check, CheckCircle2, Lock, ScanEye } from 'lucide-react';
import { PageTransition } from './MotionPrimitives';

export interface StudioStep {
  id: number;
  label: string;
}

interface ReportStudioShellProps {
  variant: 'lost' | 'found';
  eyebrow: string;
  heading: string;
  step: number;
  steps: readonly StudioStep[];
  canJumpToStep: (stepId: number) => boolean;
  onSelectStep: (stepId: number) => void;
  sidebarNote: string;
  error: string | null;
  success: string | null;
  children: React.ReactNode;
}

/**
 * Shared full-width split guided workflow shell for Lost and Found intake studios.
 */
export function ReportStudioShell({
  variant,
  eyebrow,
  heading,
  step,
  steps,
  canJumpToStep,
  onSelectStep,
  sidebarNote,
  error,
  success,
  children,
}: ReportStudioShellProps) {
  const progressPct = Math.round((step / steps.length) * 100);
  const currentLabel = steps[step - 1]?.label ?? '';
  const isLost = variant === 'lost';

  return (
    <PageTransition className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left Midnight Navy Vertical Step Rail */}
        <aside className="lg:col-span-4 trace-dark-stage p-6 sm:p-7 space-y-6 lg:sticky lg:top-24">
          <div className="pointer-events-none absolute inset-0 trace-grid-bg opacity-35" />
          <div
            className="pointer-events-none absolute -top-16 -right-12 h-48 w-48 rounded-full blur-[80px] opacity-25"
            style={{ background: isLost ? '#8065FF' : '#27DCC0' }}
          />

          <div className="relative space-y-2.5">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider"
              style={{
                background: isLost ? 'rgba(232,162,59,0.14)' : 'rgba(39,220,192,0.14)',
                color: isLost ? '#F5C469' : '#27DCC0',
                border: isLost ? '1px solid rgba(232,162,59,0.32)' : '1px solid rgba(39,220,192,0.32)',
              }}
            >
              {isLost ? <ScanEye className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              {eyebrow}
            </span>

            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F7F7FC]">
              {heading}
            </h1>
            <p className="text-xs text-[#B8BCD4]">
              Step {step} of {steps.length} · <span className="text-[#F7F7FC] font-semibold">{currentLabel}</span>
            </p>
          </div>

          {/* Progress Meter */}
          <div className="relative space-y-2">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#8589A5]">
              <span>Workflow Progress</span>
              <span className="text-[#27DCC0]">{progressPct}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
              <motion.div
                animate={{ width: `${progressPct}%` }}
                transition={{ duration: 0.25 }}
                className="h-full rounded-full"
                style={{
                  background: isLost
                    ? 'linear-gradient(90deg, #8065FF, #27DCC0)'
                    : 'linear-gradient(90deg, #27DCC0, #8065FF)',
                }}
              />
            </div>
          </div>

          {/* Desktop Vertical Step List */}
          <nav aria-label="Reporting workflow steps" className="relative hidden lg:flex flex-col gap-1.5">
            {steps.map((s) => {
              const done = s.id < step;
              const active = s.id === step;
              const clickable = canJumpToStep(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    if (clickable) onSelectStep(s.id);
                  }}
                  className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs font-medium transition-all ${
                    clickable ? 'cursor-pointer hover:bg-white/[0.06]' : 'cursor-default'
                  }`}
                  style={{
                    backgroundColor: active ? 'rgba(128,101,255,0.2)' : 'transparent',
                    border: active ? '1px solid rgba(183,166,255,0.38)' : '1px solid transparent',
                    color: active ? '#F7F7FC' : done ? '#27DCC0' : '#8589A5',
                  }}
                >
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                    style={{
                      backgroundColor: active
                        ? '#8065FF'
                        : done
                          ? 'rgba(39,220,192,0.16)'
                          : 'rgba(255,255,255,0.06)',
                      color: active ? '#FFFFFF' : done ? '#27DCC0' : '#8589A5',
                      border: done ? '1px solid rgba(39,220,192,0.4)' : '1px solid rgba(255,255,255,0.1)',
                    }}
                  >
                    {done ? <Check className="h-3.5 w-3.5" /> : s.id}
                  </span>
                  <span className="truncate font-semibold">{s.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Compact Mobile Step Pills */}
          <div className="relative grid grid-cols-4 sm:grid-cols-7 gap-1.5 lg:hidden">
            {steps.map((s) => {
              const done = s.id < step;
              const active = s.id === step;
              const clickable = canJumpToStep(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    if (clickable) onSelectStep(s.id);
                  }}
                  className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium text-left ${
                    clickable ? 'cursor-pointer' : 'cursor-default'
                  }`}
                  style={{
                    backgroundColor: active ? 'rgba(128,101,255,0.22)' : 'rgba(255,255,255,0.04)',
                    color: active ? '#F7F7FC' : done ? '#27DCC0' : '#8589A5',
                  }}
                >
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-current text-[9px]">
                    {done ? <Check className="h-2.5 w-2.5" /> : s.id}
                  </span>
                  <span className="truncate">{s.label}</span>
                </button>
              );
            })}
          </div>

          <div
            className="relative rounded-xl p-3.5 text-xs text-[#B8BCD4] leading-relaxed"
            style={{
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.09)',
            }}
          >
            {sidebarNote}
          </div>
        </aside>

        {/* Right Interactive Step Canvas */}
        <div className="lg:col-span-8 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border p-3.5 text-sm text-[var(--danger)] border-[var(--danger)] bg-[var(--surface)]">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div className="flex items-start gap-2 rounded-xl border p-3.5 text-sm text-[var(--success)] border-[var(--success)] bg-[var(--surface)]">
              <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {children}
        </div>
      </div>
    </PageTransition>
  );
}
