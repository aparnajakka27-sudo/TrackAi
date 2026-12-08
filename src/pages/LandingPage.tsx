import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  EyeOff,
  Lock,
  ScanEye,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { PageTransition } from '../components/ui/MotionPrimitives';

const PROCESS_STAGES = [
  { num: '01', verb: 'UPLOAD', detail: 'Drop a photo or report details' },
  { num: '02', verb: 'DETECT', detail: 'Vision AI localizes objects & attributes' },
  { num: '03', verb: 'MATCH', detail: 'Compare evidence, location & timeline' },
  { num: '04', verb: 'VERIFY', detail: 'Answer private ownership challenges' },
  { num: '05', verb: 'RECOVER', detail: 'Mediated chat & dual handoff receipt' },
] as const;

export function LandingPage() {
  const { configStatus } = useAuth();
  const [activeProcess, setActiveProcess] = useState(1);
  const [liveCounts, setLiveCounts] = useState<{
    loaded: boolean;
    lostCount: number;
    foundCount: number;
  }>({ loaded: false, lostCount: 0, foundCount: 0 });

  useEffect(() => {
    apiRequest<Array<{ report_type: 'lost' | 'found' }>>('/reports/explorer')
      .then((rows) => {
        setLiveCounts({
          loaded: true,
          lostCount: rows.filter((r) => r.report_type === 'lost').length,
          foundCount: rows.filter((r) => r.report_type === 'found').length,
        });
      })
      .catch(() => {
        setLiveCounts({ loaded: false, lostCount: 0, foundCount: 0 });
      });
  }, []);

  return (
    <PageTransition>
      {/* ================================================================
          1. DRAMATIC FULL-WIDTH MIDNIGHT NAVY HERO
         ================================================================ */}
      <section className="trace-dark-stage trace-grid-bg relative overflow-hidden border-b border-white/10">
        {/* Atmospheric blurred orbs */}
        <motion.div
          aria-hidden="true"
          animate={{ opacity: [0.4, 0.65, 0.4], scale: [1, 1.06, 1] }}
          transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full blur-3xl"
          style={{ background: 'rgba(128, 101, 255, 0.22)' }}
        />
        <motion.div
          aria-hidden="true"
          animate={{ opacity: [0.3, 0.55, 0.3], scale: [1, 1.08, 1] }}
          transition={{ duration: 9.5, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -bottom-24 right-0 h-96 w-96 rounded-full blur-3xl"
          style={{ background: 'rgba(39, 220, 192, 0.16)' }}
        />

        <div className="relative mx-auto max-w-7xl px-4 pt-14 pb-20 sm:px-6 lg:px-8 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
            {/* Left Copy */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 space-y-7"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-[#B7A6FF]/25 bg-white/5 px-4 py-1.5 text-xs font-semibold tracking-wide text-[#B7A6FF]">
                <span className="h-2 w-2 rounded-full bg-[#27DCC0]" />
                TRACE AI · THE ART OF FINDING WHAT&apos;S LOST
              </div>

              <h1 className="font-heading text-5xl font-extrabold tracking-tight leading-[0.98] sm:text-6xl lg:text-[4.4rem] text-[#F7F7FC]">
                LOST ISN&apos;T
                <br />
                <span
                  className="bg-clip-text text-transparent"
                  style={{
                    backgroundImage: 'linear-gradient(115deg, #B7A6FF 0%, #8065FF 45%, #27DCC0 100%)',
                  }}
                >
                  THE END.
                </span>
              </h1>

              <p className="text-base sm:text-lg text-[#B7A6FF]/90 leading-relaxed max-w-xl">
                An intelligent vision system that discovers lost belongings, connects visual
                evidence and enables secure recovery.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/report-lost"
                  className="trace-btn-primary px-6 py-3.5 text-sm font-semibold"
                >
                  Report Lost Item
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/report-found"
                  className="inline-flex items-center justify-center gap-2 rounded-[0.7rem] border border-white/20 bg-white/8 px-5 py-3.5 text-sm font-semibold text-[#F7F7FC] hover:bg-white/15 transition-colors"
                >
                  Report Found Item
                </Link>
                <Link
                  to="/explorer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-3 text-sm font-semibold text-[#27DCC0] hover:underline"
                >
                  <Search className="h-4 w-4" />
                  Explore Items
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 border-t border-white/10 text-xs text-[#8589A5]">
                <Link
                  to="/vision-lab"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#27DCC0] hover:underline"
                >
                  <ScanEye className="h-4 w-4" />
                  Open AI Vision Lab →
                </Link>
                <span className="inline-flex items-center gap-1.5 text-[#B7A6FF]/80">
                  <Lock className="h-3.5 w-3.5 text-[#8065FF]" />
                  Private verification &amp; signed-URL storage
                </span>
              </div>
            </motion.div>

            {/* Right: Large Immersive Computer-Vision Scanning Composition */}
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6"
            >
              <div className="relative min-h-[430px] rounded-3xl border border-white/15 bg-[#161936]/90 p-5 sm:p-7 shadow-2xl overflow-hidden">
                {/* Subtle HUD header */}
                <div className="flex items-center justify-between border-b border-white/10 pb-3.5 mb-5">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#27DCC0]" />
                    <span className="text-xs font-semibold tracking-wide text-[#F7F7FC]">
                      VISION DISCOVERY CANVAS · ILLUSTRATIVE PREVIEW
                    </span>
                  </div>
                  <span className="rounded-full border border-[#27DCC0]/35 bg-[#27DCC0]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#27DCC0]">
                    Ready to Scan
                  </span>
                </div>

                {/* Connecting SVG Curve between Specimen A & Specimen B */}
                <svg
                  viewBox="0 0 460 290"
                  className="pointer-events-none absolute inset-x-4 top-20 w-[calc(100%-2rem)] h-[280px] opacity-80"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="heroCurve" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#8065FF" />
                      <stop offset="100%" stopColor="#27DCC0" />
                    </linearGradient>
                  </defs>
                  <motion.path
                    d="M 140 80 C 230 80, 220 205, 315 205"
                    fill="none"
                    stroke="url(#heroCurve)"
                    strokeWidth="2.5"
                    strokeDasharray="6 6"
                    initial={{ pathLength: 0.2, opacity: 0.4 }}
                    animate={{ pathLength: 1, opacity: [0.5, 1, 0.5] }}
                    transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
                  />
                  <circle cx="140" cy="80" r="5" fill="#8065FF" />
                  <circle cx="315" cy="205" r="5" fill="#27DCC0" />
                </svg>

                <div className="relative space-y-6">
                  {/* Floating Lost Specimen Frame with Active Scanning Beam + Bounding Box */}
                  <motion.div
                    animate={{ y: [0, -5, 0] }}
                    transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
                    className="relative max-w-sm rounded-2xl border border-[#8065FF]/40 bg-[#111329]/95 p-4 overflow-hidden shadow-lg"
                  >
                    <motion.div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 h-12"
                      style={{
                        background:
                          'linear-gradient(180deg, transparent, rgba(39,220,192,0.28), transparent)',
                        borderBottom: '1.5px solid #27DCC0',
                      }}
                      animate={{ top: ['-20%', '115%'] }}
                      transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                    />
                    <div className="flex items-center gap-4">
                      {/* Specimen SVG + Detection Bounding Box */}
                      <div className="relative h-20 w-24 shrink-0 rounded-xl border border-white/10 bg-[#1B1F3F] flex items-center justify-center">
                        <div className="absolute inset-2 rounded-lg border-2 border-[#27DCC0]">
                          <span className="absolute -top-2.5 left-1 rounded bg-[#27DCC0] px-1.5 text-[9px] font-bold text-[#111329]">
                            OBJECT
                          </span>
                        </div>
                        <svg viewBox="0 0 64 64" className="h-11 w-11 text-[#B7A6FF]" fill="none">
                          <path
                            d="M16 34v-4c0-8.8 7.2-16 16-16s16 7.2 16 16v4"
                            stroke="currentColor"
                            strokeWidth="3.5"
                            strokeLinecap="round"
                          />
                          <rect x="11" y="32" width="9" height="16" rx="4" fill="currentColor" />
                          <rect x="44" y="32" width="9" height="16" rx="4" fill="currentColor" />
                        </svg>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#27DCC0]">
                          Lost Item Frame
                        </span>
                        <p className="font-heading text-sm font-bold text-[#F7F7FC]">
                          Over-Ear Headphones
                        </p>
                        <p className="text-xs text-[#8589A5]">
                          Awaiting live Gemini Vision scan in Vision Lab
                        </p>
                      </div>
                    </div>
                  </motion.div>

                  {/* Center Match Signal Pill */}
                  <div className="flex justify-center">
                    <motion.div
                      animate={{ scale: [1, 1.04, 1] }}
                      transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
                      className="inline-flex items-center gap-2 rounded-full border border-[#27DCC0]/40 bg-[#111329] px-4 py-1.5 text-xs font-semibold text-[#F7F7FC] shadow-lg"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#8065FF]" />
                      <span>Visual &amp; Metadata Evidence Bridge</span>
                    </motion.div>
                  </div>

                  {/* Floating Found Specimen Frame (Right-aligned) */}
                  <motion.div
                    animate={{ y: [0, 5, 0] }}
                    transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
                    className="ml-auto max-w-sm rounded-2xl border border-[#27DCC0]/35 bg-[#111329]/95 p-4 shadow-lg"
                  >
                    <div className="flex items-center gap-4">
                      <div className="relative h-20 w-24 shrink-0 rounded-xl border border-white/10 bg-[#1B1F3F] flex items-center justify-center">
                        <Lock className="h-6 w-6 text-[#27DCC0]" />
                        <span className="absolute bottom-1.5 rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-semibold text-[#B7A6FF]">
                          LOCKED
                        </span>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#B7A6FF]">
                          Found Item Vault
                        </span>
                        <p className="font-heading text-sm font-bold text-[#F7F7FC]">
                          Private Attributes Isolated
                        </p>
                        <p className="text-xs text-[#8589A5]">
                          Found photos &amp; answers hidden until verified
                        </p>
                      </div>
                    </div>
                  </motion.div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ================================================================
          2. HORIZONTAL PROCESS STRIP: UPLOAD -> DETECT -> MATCH -> VERIFY -> RECOVER
         ================================================================ */}
      <section className="border-b" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-[var(--primary)]">
                Intelligence Pipeline
              </span>
              <h2 className="font-heading text-2xl sm:text-3xl font-extrabold mt-1">
                Five precision stages from loss to recovery
              </h2>
            </div>
            <Link to="/vision-lab" className="text-sm font-semibold text-[var(--primary)] hover:underline">
              Test stage 01–03 in AI Vision Lab →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {PROCESS_STAGES.map((st, idx) => {
              const active = activeProcess === idx;
              return (
                <button
                  key={st.verb}
                  type="button"
                  onMouseEnter={() => setActiveProcess(idx)}
                  onClick={() => setActiveProcess(idx)}
                  className="text-left rounded-2xl border p-5 transition-all cursor-pointer"
                  style={
                    active
                      ? {
                          backgroundColor: '#111329',
                          borderColor: '#8065FF',
                          color: '#F7F7FC',
                        }
                      : {
                          backgroundColor: 'var(--bg)',
                          borderColor: 'var(--border)',
                          color: 'var(--text)',
                        }
                  }
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="font-heading text-xs font-extrabold tracking-widest"
                      style={{ color: active ? '#27DCC0' : 'var(--primary)' }}
                    >
                      {st.num}
                    </span>
                    {idx < PROCESS_STAGES.length - 1 && (
                      <ArrowRight
                        className="hidden lg:block h-4 w-4"
                        style={{ color: active ? '#B7A6FF' : 'var(--muted)' }}
                      />
                    )}
                  </div>
                  <p className="font-heading text-xl font-extrabold tracking-tight mt-3">
                    {st.verb}
                  </p>
                  <p
                    className="text-xs mt-1.5 leading-relaxed"
                    style={{ color: active ? '#B7A6FF' : 'var(--muted)' }}
                  >
                    {st.detail}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================================================================
          3. AI IMAGE RECOGNITION + 4. VISUAL MATCHING + 5. PRIVACY VERIFICATION
         ================================================================ */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 space-y-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Dark Featured AI Vision Lab Block (7 cols) */}
          <div className="lg:col-span-7 trace-dark-stage trace-grid-bg rounded-3xl p-8 sm:p-10 flex flex-col justify-between gap-6 border border-white/10">
            <div className="space-y-4">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#27DCC0]">
                <ScanEye className="h-4 w-4" /> AI Vision Lab
              </span>
              <h2 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#F7F7FC]">
                Computer vision that extracts evidence—never guesswork.
              </h2>
              <p className="text-sm sm:text-base text-[#B7A6FF]/90 leading-relaxed">
                Upload any item photograph to detect bounding boxes, category, dominant colors,
                shape, visible text, and distinctive marks. Uncertain brands or serials stay
                honestly marked <em>&ldquo;Not identified&rdquo;</em>.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/vision-lab" className="trace-btn-primary">
                <ScanEye className="h-4 w-4" /> Launch AI Vision Lab
              </Link>
              <Link
                to="/explorer"
                className="inline-flex items-center gap-2 rounded-[0.7rem] border border-white/20 bg-white/8 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/15"
              >
                Visual Search in Discover
              </Link>
            </div>
          </div>

          {/* Light Privacy Vault Block (5 cols) */}
          <div className="lg:col-span-5 trace-card p-8 sm:p-10 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--primary)]">
                <EyeOff className="h-4 w-4" /> Privacy-First Architecture
              </span>
              <h2 className="font-heading text-2xl font-extrabold">
                Found photos &amp; secret traits stay sealed
              </h2>
              <p className="text-sm text-[var(--muted)] leading-relaxed">
                Found reports isolate private attributes behind PostgreSQL Row-Level Security and
                store images in a private bucket accessible only via short-lived signed URLs after
                verification approval.
              </p>
            </div>
            <ul className="space-y-2.5 text-xs font-medium text-[var(--text)]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[var(--success)] shrink-0" />
                Server-side verification with attempt limits &amp; admin escalation
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[var(--success)] shrink-0" />
                Dual handover &amp; receipt confirmation before recovery closes
              </li>
            </ul>
          </div>
        </div>

        {/* 6. LIVE PLATFORM STATISTICS (Actual Data Only) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="trace-card p-6">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              Active Lost Reports
            </p>
            <p className="font-heading text-4xl font-extrabold mt-2">
              {liveCounts.loaded ? liveCounts.lostCount : '—'}
            </p>
            <p className="text-xs text-[var(--muted)] mt-1">
              {liveCounts.loaded ? 'Live database records' : 'Connect database to inspect live counts'}
            </p>
          </div>
          <div className="trace-card p-6">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              Active Found Reports
            </p>
            <p className="font-heading text-4xl font-extrabold mt-2">
              {liveCounts.loaded ? liveCounts.foundCount : '—'}
            </p>
            <p className="text-xs text-[var(--muted)] mt-1">
              {liveCounts.loaded
                ? 'Private verification attributes protected'
                : 'Connect database to inspect live counts'}
            </p>
          </div>
          <div className="trace-card p-6">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              Gemini Vision Engine
            </p>
            <p className="font-heading text-xl font-extrabold mt-2 text-[var(--primary)]">
              {configStatus?.geminiConfigured
                ? `${configStatus.geminiModel} · Connected`
                : 'Deterministic Fallback'}
            </p>
            <p className="text-xs text-[var(--muted)] mt-1">
              {configStatus?.geminiConfigured
                ? 'Live AI Vision Lab & structured match reasoning active'
                : 'Add GEMINI_API_KEY in .env to enable Vision Lab'}
            </p>
          </div>
        </div>
      </section>

      {/* 7. FINAL CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="trace-dark-stage rounded-3xl p-8 sm:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-6 border border-white/10">
          <div className="space-y-2 max-w-xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#27DCC0]">
              <ShieldCheck className="h-4 w-4" /> Start an Investigation
            </span>
            <h2 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#F7F7FC]">
              Find what matters. Recover with confidence.
            </h2>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/vision-lab" className="trace-btn-primary">
              <ScanEye className="h-4 w-4" /> Open AI Vision Lab
            </Link>
            <Link
              to="/report-lost"
              className="inline-flex items-center gap-2 rounded-[0.7rem] border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white hover:bg-white/20"
            >
              Report Lost Item <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </PageTransition>
  );
}
