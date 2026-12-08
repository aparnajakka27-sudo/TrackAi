import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ITEM_CATEGORIES } from '@shared/constants';
import type { VisionAnalysisResult } from '@shared/types';
import { apiRequest, ApiError } from '../lib/api';
import { validateImageFileClient } from '../lib/validators';
import { useAuth } from '../context/AuthContext';
import { PageTransition } from '../components/ui/MotionPrimitives';
import {
  VISION_SCAN_STAGES,
  VisionScannerOverlay,
} from '../components/ui/VisionScannerOverlay';
import { StatusBadge } from '../components/StatusBadge';
import { CategoryIllustration } from '../components/ui/CategoryIllustration';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  FileSearch,
  FolderCheck,
  ImagePlus,
  RefreshCw,
  ScanEye,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';

interface VisualSearchHit {
  report_type: 'lost' | 'found';
  similarity_score: number;
  report: {
    id: string;
    title: string;
    category: string;
    color: string;
    status: string;
    images?: Array<{ public_url?: string | null }>;
  };
}

export function VisionLabPage() {
  const navigate = useNavigate();
  const { configStatus } = useAuth();

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [scanning, setScanning] = useState(false);
  const [stageIdx, setStageIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [configError, setConfigError] = useState(false);

  const [analysis, setAnalysis] = useState<VisionAnalysisResult | null>(null);

  const [editedCategory, setEditedCategory] = useState<string>(ITEM_CATEGORIES[0]);
  const [editedTitle, setEditedTitle] = useState('');
  const [editedColor, setEditedColor] = useState('');
  const [editedBrand, setEditedBrand] = useState('');
  const [editedSummary, setEditedSummary] = useState('');

  const [searchingMatches, setSearchingMatches] = useState(false);
  const [searchResults, setSearchResults] = useState<VisualSearchHit[] | null>(null);

  useEffect(() => {
    if (!scanning) return;
    const timer = window.setInterval(() => {
      setStageIdx((prev) =>
        prev < VISION_SCAN_STAGES.length - 2 ? prev + 1 : prev
      );
    }, 650);
    return () => window.clearInterval(timer);
  }, [scanning]);

  const handleSelectedFile = (incoming: File | undefined) => {
    if (!incoming) return;
    setError(null);
    setConfigError(false);

    const check = validateImageFileClient(incoming);
    if (!check.valid) {
      setError(check.error || 'Invalid image file.');
      return;
    }

    setFile(incoming);
    setPreviewUrl(URL.createObjectURL(incoming));
    setAnalysis(null);
    setSearchResults(null);
  };

  const clearImage = () => {
    setFile(null);
    setPreviewUrl(null);
    setAnalysis(null);
    setSearchResults(null);
    setError(null);
    setConfigError(false);
  };

  const runVisionScan = async () => {
    if (!file) return;
    setScanning(true);
    setStageIdx(0);
    setError(null);
    setConfigError(false);

    try {
      const fd = new FormData();
      fd.append('image', file);

      const res = await apiRequest<VisionAnalysisResult>('/vision/analyze', {
        method: 'POST',
        body: fd,
      });

      setStageIdx(VISION_SCAN_STAGES.length - 1);
      setAnalysis(res);
      setEditedCategory(res.category);
      setEditedTitle(res.suggested_title);
      setEditedColor(res.main_colors[0] || '');
      setEditedBrand(res.brand_or_model);
      setEditedSummary(res.public_summary);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'GEMINI_NOT_CONFIGURED') {
        setConfigError(true);
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'AI Vision analysis failed.');
      }
    } finally {
      setScanning(false);
    }
  };

  const runVisualSearch = async () => {
    if (!analysis) return;
    setSearchingMatches(true);
    setError(null);
    try {
      const hits = await apiRequest<VisualSearchHit[]>('/vision/visual-search', {
        method: 'POST',
        body: JSON.stringify({
          category: editedCategory,
          object_type: analysis.object_type,
          main_colors: editedColor ? [editedColor, ...analysis.main_colors] : analysis.main_colors,
          brand_or_model: editedBrand,
          public_summary: editedSummary,
          distinctive_characteristics: analysis.distinctive_characteristics,
          report_type: 'all',
        }),
      });
      setSearchResults(hits);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Visual match search failed.');
    } finally {
      setSearchingMatches(false);
    }
  };

  const proceedToReport = (target: '/report-lost' | '/report-found') => {
    navigate(target, {
      state: {
        prefillFile: file,
        prefillVision: analysis
          ? {
              ...analysis,
              category: editedCategory,
              suggested_title: editedTitle,
              main_colors: editedColor ? [editedColor] : analysis.main_colors,
              brand_or_model: editedBrand,
              public_summary: editedSummary,
            }
          : null,
      },
    });
  };

  // Explicit 4-stage AI status panel driven ONLY by actual client/backend completion
  const aiStatuses = [
    { label: 'IMAGE RECEIVED', done: Boolean(file) },
    { label: 'OBJECT DETECTED', done: Boolean(analysis) },
    { label: 'ATTRIBUTES EXTRACTED', done: Boolean(analysis) },
    { label: 'MATCH SEARCH COMPLETED', done: searchResults !== null },
  ];

  return (
    <PageTransition className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Studio Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[var(--accent)]">
            <ScanEye className="h-4 w-4" /> Computer-Vision Workstation
          </span>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold mt-1">
            AI Vision Lab
          </h1>
        </div>
        <span
          className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold self-start"
          style={{
            borderColor: 'var(--border)',
            backgroundColor: 'var(--surface)',
            color: configStatus?.geminiConfigured ? 'var(--success)' : 'var(--warning)',
          }}
        >
          <span className="h-2 w-2 rounded-full bg-current" />
          {configStatus?.geminiConfigured
            ? `Live Gemini Vision (${configStatus.geminiModel})`
            : 'Gemini API Key Required'}
        </span>
      </div>

      {configError && (
        <div
          className="trace-card p-4 flex items-start gap-3 border"
          style={{
            borderColor: 'color-mix(in srgb, var(--warning) 45%, var(--border))',
            backgroundColor: 'color-mix(in srgb, var(--warning) 9%, var(--surface))',
          }}
        >
          <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--warning)] mt-0.5" />
          <div className="text-sm space-y-0.5">
            <p className="font-semibold">Gemini Vision Key Required</p>
            <p className="text-[var(--muted)]">
              Add <code className="font-mono">GEMINI_API_KEY</code> to <code className="font-mono">.env</code> and restart the server.
            </p>
          </div>
        </div>
      )}

      {error && !configError && (
        <div
          role="alert"
          className="trace-card p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--danger)] border-[var(--danger)]"
        >
          <span>{error}</span>
          {file && (
            <button
              type="button"
              onClick={runVisionScan}
              disabled={scanning}
              className="trace-btn-secondary py-1.5 px-3 text-xs text-[var(--text)]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry Scan
            </button>
          )}
        </div>
      )}

      {/* 3-PANEL FULL-SCREEN WORKSPACE: Left Controls | Center Dark Optical Canvas | Right Inspector */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* LEFT PANEL: Upload & Image Controls (3 cols) */}
        <div className="lg:col-span-3 trace-card p-5 space-y-5">
          <div className="space-y-1">
            <h2 className="font-heading text-sm font-bold uppercase tracking-wider text-[var(--muted)]">
              1. Image Input
            </h2>
            <p className="text-xs text-[var(--muted)]">
              JPEG, PNG, or WebP up to 5 MB.
            </p>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              handleSelectedFile(e.dataTransfer.files[0]);
            }}
            className="rounded-2xl border-2 border-dashed p-5 text-center space-y-3 transition-colors"
            style={{
              borderColor: dragActive ? 'var(--accent)' : 'var(--border)',
              backgroundColor: dragActive ? 'var(--surface-muted)' : 'var(--surface-subtle)',
            }}
          >
            <ImagePlus className="h-7 w-7 mx-auto text-[var(--primary)]" />
            <p className="text-xs font-medium text-[var(--text)]">
              Drop an item photograph here
            </p>
            <div className="flex flex-col gap-2">
              <label className="trace-btn-primary py-2 px-3 text-xs cursor-pointer w-full">
                Browse Files
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleSelectedFile(e.target.files?.[0])}
                  className="sr-only"
                />
              </label>
              <label className="trace-btn-secondary py-2 px-3 text-xs cursor-pointer w-full">
                <Camera className="h-3.5 w-3.5 text-[var(--accent)]" />
                Capture Camera
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  onChange={(e) => handleSelectedFile(e.target.files?.[0])}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {file && (
            <div
              className="rounded-xl border p-3.5 space-y-3 text-xs"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
            >
              <div>
                <p className="font-semibold truncate text-[var(--text)]">{file.name}</p>
                <p className="text-[var(--muted)] mt-0.5">
                  {(file.size / 1024).toFixed(1)} KB · {file.type}
                </p>
              </div>
              <div className="flex gap-2">
                <label className="trace-btn-secondary py-1.5 px-2.5 text-xs flex-1 cursor-pointer">
                  <RefreshCw className="h-3.5 w-3.5" /> Replace
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => handleSelectedFile(e.target.files?.[0])}
                    className="sr-only"
                  />
                </label>
                <button
                  type="button"
                  onClick={clearImage}
                  className="trace-btn-secondary py-1.5 px-2.5 text-xs text-[var(--danger)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={runVisionScan}
                disabled={scanning}
                className="trace-btn-primary w-full py-2.5"
              >
                <ScanEye className="h-4 w-4" />
                {scanning ? 'Scanning...' : analysis ? 'Re-Run Scan' : 'Analyze Object'}
              </button>
            </div>
          )}
        </div>

        {/* CENTER STAGE: Large Dark Optical Inspection Canvas + AI Status Panel (5 cols) */}
        <div className="lg:col-span-5 trace-dark-stage trace-grid-bg rounded-2xl border border-white/10 p-5 space-y-4 shadow-xl">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold uppercase tracking-widest text-[#B7A6FF]">
              2. Optical Inspection Canvas
            </span>
            <span className="text-[#27DCC0] font-semibold">
              {scanning ? 'Scanning Active' : analysis ? 'Detection Ready' : 'Standby'}
            </span>
          </div>

          {!previewUrl ? (
            <div className="flex min-h-[340px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-black/20 p-8 text-center space-y-3">
              <ScanEye className="h-10 w-10 text-[#27DCC0]" />
              <p className="font-heading text-base font-bold text-[#F7F7FC]">
                Awaiting specimen photograph
              </p>
              <p className="text-xs text-[#8589A5] max-w-xs">
                Upload a photo on the left to inspect bounding boxes, visual features, and live match candidates.
              </p>
            </div>
          ) : (
            <VisionScannerOverlay
              imageSrc={previewUrl}
              scanning={scanning}
              activeStageIndex={stageIdx}
              boundingBoxes={analysis?.bounding_boxes ?? []}
            />
          )}

          {/* Explicit 4-Stage AI Status Panel */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
            {aiStatuses.map((st) => (
              <div
                key={st.label}
                className="flex items-center gap-2 rounded-xl border px-3 py-2 text-[10px] font-bold tracking-wider"
                style={{
                  borderColor: st.done ? 'rgba(39, 220, 192, 0.45)' : 'rgba(255,255,255,0.1)',
                  backgroundColor: st.done ? 'rgba(39, 220, 192, 0.1)' : 'rgba(255,255,255,0.03)',
                  color: st.done ? '#27DCC0' : '#8589A5',
                }}
              >
                <span
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: st.done ? '#27DCC0' : 'rgba(255,255,255,0.1)',
                    color: st.done ? '#111329' : '#8589A5',
                  }}
                >
                  <Check className="h-2.5 w-2.5" />
                </span>
                <span className="truncate">{st.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* RIGHT PANEL: Detected Attributes & Actions Inspector (4 cols) */}
        <div className="lg:col-span-4 trace-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border)' }}>
            <h2 className="font-heading text-sm font-bold uppercase tracking-wider text-[var(--muted)]">
              3. Detected Attributes
            </h2>
            {analysis?.confidence !== null && analysis?.confidence !== undefined && (
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                style={{ backgroundColor: 'var(--surface-muted)', color: 'var(--primary)' }}
              >
                {Math.round(analysis.confidence * 100)}% Conf.
              </span>
            )}
          </div>

          {!analysis ? (
            <div className="py-12 text-center space-y-3">
              <Sparkles className="h-8 w-8 mx-auto text-[var(--primary)]" />
              <p className="font-heading text-base font-bold">No Scan Results Yet</p>
              <p className="text-xs text-[var(--muted)] max-w-xs mx-auto leading-relaxed">
                Click <strong>Analyze Object</strong> after uploading an image. Uncertain brands and text always display <em>&ldquo;Not identified&rdquo;</em>.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--success)]">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {analysis.object_type} ({analysis.model_used})
                </span>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                    Category (Editable)
                  </label>
                  <select
                    value={editedCategory}
                    onChange={(e) => setEditedCategory(e.target.value)}
                    className="trace-input py-2 text-xs"
                  >
                    {ITEM_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                      Primary Color
                    </label>
                    <input
                      value={editedColor}
                      onChange={(e) => setEditedColor(e.target.value)}
                      className="trace-input py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                      Brand / Model
                    </label>
                    <input
                      value={editedBrand}
                      onChange={(e) => setEditedBrand(e.target.value)}
                      className="trace-input py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                    Suggested Title
                  </label>
                  <input
                    value={editedTitle}
                    onChange={(e) => setEditedTitle(e.target.value)}
                    className="trace-input py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                    Public Summary
                  </label>
                  <textarea
                    rows={2}
                    value={editedSummary}
                    onChange={(e) => setEditedSummary(e.target.value)}
                    className="trace-input py-2 text-xs"
                  />
                </div>
              </div>

              <div
                className="rounded-xl border p-3.5 space-y-1.5 text-xs"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
              >
                <p>
                  <strong>Colors:</strong> {analysis.main_colors.join(', ') || 'Not identified'}
                </p>
                <p>
                  <strong>Shape:</strong> {analysis.shape_and_appearance}
                </p>
                <p>
                  <strong>Visible Text:</strong> {analysis.visible_text || 'Not identified'}
                </p>
                <p>
                  <strong>Characteristics:</strong>{' '}
                  {analysis.distinctive_characteristics.join('; ') || 'Not identified'}
                </p>
                <p>
                  <strong>Other Objects:</strong>{' '}
                  {analysis.other_detected_objects.join(', ') || 'None'}
                </p>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={runVisualSearch}
                  disabled={searchingMatches}
                  className="trace-btn-primary w-full"
                >
                  <Search className="h-4 w-4" />
                  {searchingMatches ? 'Searching Matches...' : 'Search Potential Matches'}
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => proceedToReport('/report-lost')}
                    className="trace-btn-secondary py-2 px-2.5 text-xs"
                  >
                    <FileSearch className="h-3.5 w-3.5 text-[var(--warning)]" /> Report Lost
                  </button>
                  <button
                    type="button"
                    onClick={() => proceedToReport('/report-found')}
                    className="trace-btn-secondary py-2 px-2.5 text-xs"
                  >
                    <FolderCheck className="h-3.5 w-3.5 text-[var(--accent)]" /> Report Found
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Visual Search Results Tray */}
      {searchResults !== null && (
        <div className="space-y-4 pt-2">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-xl font-bold">
              Visual Match Candidates ({searchResults.length})
            </h2>
            <Link to="/explorer" className="text-xs font-semibold text-[var(--primary)] hover:underline">
              Open Full Discover Grid →
            </Link>
          </div>
          {searchResults.length === 0 ? (
            <div className="trace-card p-8 text-center text-sm text-[var(--muted)]">
              No close public matches found yet. Submit a Lost or Found report to save this scan and enable continuous matching.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {searchResults.map((hit) => {
                const r = hit.report;
                const thumb = r.images?.[0]?.public_url;
                const pct = Math.round(hit.similarity_score * 100);
                return (
                  <div key={`${hit.report_type}-${r.id}`} className="trace-card overflow-hidden flex flex-col">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={r.title}
                        className="h-40 w-full object-cover border-b"
                        style={{ borderColor: 'var(--border)' }}
                      />
                    ) : (
                      <CategoryIllustration category={r.category} />
                    )}
                    <div className="p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase"
                          style={{ backgroundColor: 'var(--surface-muted)', color: 'var(--primary)' }}
                        >
                          {hit.report_type} · Est. {pct}%
                        </span>
                        <StatusBadge status={r.status} />
                      </div>
                      <h3 className="font-heading font-bold text-sm line-clamp-1">{r.title}</h3>
                      <p className="text-xs text-[var(--muted)]">
                        {r.category} · {r.color}
                      </p>
                      <Link
                        to="/explorer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline pt-1"
                      >
                        Inspect in Discover <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </PageTransition>
  );
}
