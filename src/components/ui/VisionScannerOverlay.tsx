import { motion } from 'framer-motion';
import { Check, Loader2 } from 'lucide-react';
import type { VisionBoundingBox } from '@shared/types';

export const VISION_SCAN_STAGES = [
  'Uploading image',
  'Detecting objects',
  'Identifying visual characteristics',
  'Extracting searchable attributes',
  'Searching potential matches',
  'Preparing results',
] as const;

export function VisionScannerOverlay({
  imageSrc,
  scanning,
  activeStageIndex = 0,
  boundingBoxes = [],
}: {
  imageSrc: string;
  scanning: boolean;
  activeStageIndex?: number;
  boundingBoxes?: VisionBoundingBox[];
}) {
  return (
    <div className="space-y-4">
      <div
        className="relative overflow-hidden rounded-2xl border bg-[#141626]"
        style={{ borderColor: 'var(--border)' }}
      >
        <img
          src={imageSrc}
          alt="Uploaded item for AI Vision scan"
          className="w-full max-h-[380px] object-contain mx-auto block"
        />

        {/* Viewfinder corner reticles */}
        <div className="pointer-events-none absolute inset-3">
          <span className="absolute top-0 left-0 h-5 w-5 border-t-2 border-l-2 border-[#13B8A6] rounded-tl-md" />
          <span className="absolute top-0 right-0 h-5 w-5 border-t-2 border-r-2 border-[#13B8A6] rounded-tr-md" />
          <span className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-[#7563E8] rounded-bl-md" />
          <span className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-[#7563E8] rounded-br-md" />
        </div>

        {/* Animated Computer-Vision Scanning Beam */}
        {scanning && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 h-16"
            style={{
              background:
                'linear-gradient(180deg, transparent 0%, rgba(19, 184, 166, 0.28) 50%, rgba(117, 99, 232, 0.45) 95%, #13B8A6 100%)',
              borderBottom: '2px solid #13B8A6',
            }}
            initial={{ top: '-15%' }}
            animate={{ top: ['-15%', '105%'] }}
            transition={{ duration: 1.9, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}

        {/* Real Detection Bounding Boxes (only when returned by backend) */}
        {!scanning &&
          boundingBoxes.map((b, idx) => {
            const [ymin, xmin, ymax, xmax] = b.box_2d;
            const top = Math.max(0, Math.min(95, ymin / 10));
            const left = Math.max(0, Math.min(95, xmin / 10));
            const height = Math.max(5, Math.min(100 - top, (ymax - ymin) / 10));
            const width = Math.max(5, Math.min(100 - left, (xmax - xmin) / 10));

            return (
              <motion.div
                key={`${b.label}-${idx}`}
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.35, delay: idx * 0.08 }}
                className="pointer-events-none absolute rounded-lg border-2"
                style={{
                  top: `${top}%`,
                  left: `${left}%`,
                  width: `${width}%`,
                  height: `${height}%`,
                  borderColor: idx === 0 ? '#13B8A6' : '#7563E8',
                  backgroundColor:
                    idx === 0 ? 'rgba(19, 184, 166, 0.08)' : 'rgba(117, 99, 232, 0.08)',
                }}
              >
                <span
                  className="absolute -top-6 left-0 rounded-md px-2 py-0.5 text-[11px] font-bold text-white shadow-sm whitespace-nowrap"
                  style={{
                    backgroundColor: idx === 0 ? '#13B8A6' : '#7563E8',
                  }}
                >
                  {b.label}
                </span>
              </motion.div>
            );
          })}
      </div>

      {/* Processing Stages Stepper */}
      {scanning && (
        <div
          className="rounded-xl border p-4 space-y-3"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="inline-flex items-center gap-2 text-[var(--primary)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              {VISION_SCAN_STAGES[activeStageIndex] || 'Analyzing image...'}
            </span>
            <span className="text-[var(--muted)]">
              Stage {Math.min(activeStageIndex + 1, VISION_SCAN_STAGES.length)} /{' '}
              {VISION_SCAN_STAGES.length}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {VISION_SCAN_STAGES.map((stage, i) => {
              const done = i < activeStageIndex;
              const current = i === activeStageIndex;
              return (
                <div
                  key={stage}
                  className="flex items-center gap-1.5 text-[11px] rounded-lg px-2.5 py-1.5"
                  style={{
                    backgroundColor: current
                      ? 'var(--surface-muted)'
                      : 'var(--surface-subtle)',
                    color: done
                      ? 'var(--success)'
                      : current
                        ? 'var(--primary)'
                        : 'var(--muted)',
                  }}
                >
                  {done ? (
                    <Check className="h-3 w-3 shrink-0" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-current shrink-0" />
                  )}
                  <span className="truncate font-medium">{stage}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
