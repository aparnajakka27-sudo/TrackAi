import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  ITEM_CATEGORIES,
  MAX_IMAGE_SIZE_BYTES,
} from '@shared/constants';
import { apiRequest, ApiError } from '../lib/api';
import { validateReportDate } from '../lib/validators';
import { ReportStudioShell } from '../components/ui/ReportStudioShell';
import {
  VISION_SCAN_STAGES,
  VisionScannerOverlay,
} from '../components/ui/VisionScannerOverlay';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  ImagePlus,
  Loader2,
  Plus,
  ScanEye,
  Trash2,
  X,
} from 'lucide-react';
import type {
  LostReport,
  PrivateItemAttributeInput,
  VisionAnalysisResult,
} from '@shared/types';

const STEPS = [
  { id: 1, label: 'Upload Image' },
  { id: 2, label: 'AI Analysis' },
  { id: 3, label: 'Attributes' },
  { id: 4, label: 'Description' },
  { id: 5, label: 'Location & Date' },
  { id: 6, label: 'Private Details' },
  { id: 7, label: 'Review & Submit' },
];

export function ReportLostPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const location = useLocation();
  const navState = location.state as {
    prefillFile?: File | null;
    prefillVision?: VisionAnalysisResult | null;
  } | null;

  const [step, setStep] = useState(isEditing ? 3 : navState?.prefillVision ? 3 : 1);
  const [title, setTitle] = useState(navState?.prefillVision?.suggested_title || '');
  const [category, setCategory] = useState<string>(
    navState?.prefillVision?.category || ITEM_CATEGORIES[0]
  );
  const [description, setDescription] = useState(
    navState?.prefillVision?.public_summary || ''
  );
  const [brand, setBrand] = useState(
    navState?.prefillVision?.brand_or_model &&
      navState.prefillVision.brand_or_model !== 'Not identified'
      ? navState.prefillVision.brand_or_model
      : ''
  );
  const [color, setColor] = useState(navState?.prefillVision?.main_colors?.[0] || '');
  const [distinctiveFeatures, setDistinctiveFeatures] = useState(
    navState?.prefillVision?.distinctive_characteristics?.join(', ') || ''
  );
  const [lastSeenLocation, setLastSeenLocation] = useState('');
  const [dateLost, setDateLost] = useState(new Date().toISOString().slice(0, 10));
  const [approximateTime, setApproximateTime] = useState('');
  const [contactMethod, setContactMethod] = useState<'in_app_messaging' | 'mediated_handoff'>(
    'in_app_messaging'
  );
  const [privateAttrs, setPrivateAttrs] = useState<PrivateItemAttributeInput[]>([
    {
      attribute_key: 'identifying_detail',
      question_prompt: 'What private detail proves ownership?',
      expected_answer: '',
    },
  ]);

  const [files, setFiles] = useState<File[]>(
    navState?.prefillFile ? [navState.prefillFile] : []
  );
  const [previews, setPreviews] = useState<string[]>(
    navState?.prefillFile ? [URL.createObjectURL(navState.prefillFile)] : []
  );
  const [dragActive, setDragActive] = useState(false);

  // AI Vision state
  const [visionResult, setVisionResult] = useState<VisionAnalysisResult | null>(
    navState?.prefillVision ?? null
  );
  const [scanning, setScanning] = useState(false);
  const [scanStageIdx, setScanStageIdx] = useState(0);
  const [scanNotice, setScanNotice] = useState<string | null>(null);

  const [loading, setLoading] = useState(isEditing);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!scanning) return;
    const t = window.setInterval(() => {
      setScanStageIdx((prev) =>
        prev < VISION_SCAN_STAGES.length - 2 ? prev + 1 : prev
      );
    }, 650);
    return () => window.clearInterval(t);
  }, [scanning]);

  useEffect(() => {
    if (!id) return;
    apiRequest<LostReport>(`/reports/lost/${id}`)
      .then((r) => {
        setTitle(r.title);
        setCategory(r.category);
        setDescription(r.description);
        setBrand(r.brand || '');
        setColor(r.color);
        setDistinctiveFeatures(r.distinctive_features || '');
        setLastSeenLocation(r.last_seen_location);
        setDateLost(r.date_lost);
        setApproximateTime(r.approximate_time || '');
        setContactMethod(r.preferred_contact_method);
        if (r.private_attributes && r.private_attributes.length > 0) {
          setPrivateAttrs(
            r.private_attributes.map((a) => ({
              attribute_key: a.attribute_key,
              question_prompt: a.question_prompt,
              expected_answer: a.expected_answer,
              hint: a.hint || '',
            }))
          );
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load report.'))
      .finally(() => setLoading(false));
  }, [id]);

  const addFiles = (incoming: File[]) => {
    setError(null);
    const valid: File[] = [];
    for (const f of incoming) {
      if (
        !ALLOWED_IMAGE_MIME_TYPES.includes(
          f.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
        )
      ) {
        setError('Only JPEG, PNG, and WebP images are permitted.');
        continue;
      }
      if (f.size > MAX_IMAGE_SIZE_BYTES) {
        setError('Each image must be 5 MB or smaller.');
        continue;
      }
      valid.push(f);
    }
    const merged = [...files, ...valid].slice(0, 4);
    setFiles(merged);
    setPreviews(merged.map((f) => URL.createObjectURL(f)));
    setVisionResult(null);
  };

  const removeFile = (idx: number) => {
    const next = files.filter((_, i) => i !== idx);
    setFiles(next);
    setPreviews(next.map((f) => URL.createObjectURL(f)));
    if (next.length === 0) setVisionResult(null);
  };

  const runAiScan = async () => {
    if (files.length === 0) return;
    setScanning(true);
    setScanStageIdx(0);
    setScanNotice(null);
    setError(null);

    try {
      const fd = new FormData();
      fd.append('image', files[0]);
      const res = await apiRequest<VisionAnalysisResult>('/vision/analyze', {
        method: 'POST',
        body: fd,
      });
      setScanStageIdx(VISION_SCAN_STAGES.length - 1);
      setVisionResult(res);
      if (!title) setTitle(res.suggested_title);
      setCategory(res.category);
      if (!color && res.main_colors[0]) setColor(res.main_colors[0]);
      if (!brand && res.brand_or_model && res.brand_or_model !== 'Not identified') {
        setBrand(res.brand_or_model);
      }
      if (!description) setDescription(res.public_summary);
      if (!distinctiveFeatures && res.distinctive_characteristics.length > 0) {
        setDistinctiveFeatures(res.distinctive_characteristics.join(', '));
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'GEMINI_NOT_CONFIGURED') {
        setScanNotice(
          'GEMINI_API_KEY is not configured on the server. You can continue and confirm attributes manually.'
        );
      } else {
        setScanNotice(
          err instanceof Error
            ? `${err.message} You can still fill attributes manually.`
            : 'AI scan unavailable; continue manually.'
        );
      }
    } finally {
      setScanning(false);
    }
  };

  const validateStep = (s: number): boolean => {
    setError(null);
    if (s === 3) {
      if (title.trim().length < 3) {
        setError('Please enter an item title (at least 3 characters).');
        return false;
      }
      if (color.trim().length < 2) {
        setError('Please specify the primary colour.');
        return false;
      }
    }
    if (s === 4 && description.trim().length < 10) {
      setError('Please enter a detailed description (at least 10 characters).');
      return false;
    }
    if (s === 5) {
      if (lastSeenLocation.trim().length < 2) {
        setError('Please enter the last seen location.');
        return false;
      }
      const dateCheck = validateReportDate(dateLost);
      if (!dateCheck.valid) {
        setError(dateCheck.error || 'Please select a valid date lost.');
        return false;
      }
    }
    return true;
  };

  const goNext = () => {
    if (validateStep(step)) {
      if (step === 1 && files.length === 0) {
        // Skip AI scan step if no photo was attached
        setStep(3);
      } else {
        setStep((s) => Math.min(7, s + 1));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!validateStep(3) || !validateStep(4) || !validateStep(5)) return;

    setError(null);
    setSuccess(null);
    setSubmitting(true);

    try {
      const cleanedPrivate = privateAttrs.filter((p) => p.expected_answer.trim().length > 0);
      const payload = {
        title: title.trim(),
        category,
        description: description.trim(),
        brand: brand.trim() || null,
        color: color.trim(),
        distinctive_features: distinctiveFeatures.trim() || null,
        last_seen_location: lastSeenLocation.trim(),
        date_lost: dateLost,
        approximate_time: approximateTime.trim() || null,
        preferred_contact_method: contactMethod,
        private_attributes: cleanedPrivate,
      };

      let reportId = id;
      let matchesFound = 0;

      if (isEditing && id) {
        await apiRequest(`/reports/lost/${id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        const res = await apiRequest<{ report: LostReport; matchesFound: number }>('/reports/lost', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        reportId = res.report.id;
        matchesFound = res.matchesFound;
      }

      if (reportId && files.length > 0) {
        for (let i = 0; i < files.length; i++) {
          const fd = new FormData();
          fd.append('image', files[i]);
          fd.append('report_type', 'lost');
          fd.append('report_id', reportId);
          fd.append('is_primary', String(i === 0));
          await apiRequest('/uploads/image', { method: 'POST', body: fd });
        }
      }

      setSuccess(
        isEditing
          ? 'Lost item report updated and matches re-evaluated.'
          : `Lost report submitted! AI matching evaluated candidates (${matchesFound} potential match(es) detected).`
      );
      setTimeout(() => navigate('/my-reports'), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--primary)]" />
      </div>
    );
  }

  return (
    <ReportStudioShell
      variant="lost"
      eyebrow="Lost Item Intake · AI Vision Assisted"
      heading={isEditing ? 'Edit Lost Item Report' : 'Report a Lost Item'}
      step={step}
      steps={STEPS}
      canJumpToStep={(stepId) => isEditing || stepId < step}
      onSelectStep={(stepId) => setStep(stepId)}
      sidebarNote="Upload any clear reference photo and Gemini Vision will extract visual tags, colors, and category suggestions—while keeping private ownership details protected."
      error={error}
      success={success}
    >
      <form onSubmit={handleSubmit} className="trace-card p-6 sm:p-8 lg:p-10 space-y-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.18 }}
            className="space-y-4"
          >
            {step === 1 && (
              <>
                <h2 className="font-heading text-lg font-bold">1. Upload Item Photograph</h2>
                <p className="text-xs text-[var(--muted)]">
                  Attach a photo of your lost item so AI Vision can auto-extract category, colors, and characteristics—or skip to enter details manually.
                </p>
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    addFiles(Array.from(e.dataTransfer.files));
                  }}
                  className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-8 text-center"
                  style={{
                    borderColor: dragActive ? 'var(--primary)' : 'var(--border)',
                    backgroundColor: dragActive
                      ? 'var(--surface-muted)'
                      : 'var(--surface-subtle)',
                  }}
                >
                  <ImagePlus className="h-7 w-7 text-[var(--primary)]" />
                  <p className="text-sm font-medium">
                    Drag &amp; drop up to 4 JPEG, PNG, or WebP photos (max 5 MB)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <label className="trace-btn-primary py-2 px-3.5 text-xs cursor-pointer">
                      Browse Files
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        onChange={(e) => addFiles(Array.from(e.target.files ?? []))}
                        className="sr-only"
                      />
                    </label>
                    <label className="trace-btn-secondary py-2 px-3.5 text-xs cursor-pointer">
                      <Camera className="h-3.5 w-3.5 text-[var(--accent)]" />
                      Camera
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        capture="environment"
                        onChange={(e) => addFiles(Array.from(e.target.files ?? []))}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
                {previews.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    {previews.map((src, i) => (
                      <div key={i} className="relative">
                        <img
                          src={src}
                          alt={`Preview ${i + 1}`}
                          className="h-24 w-full rounded-xl object-cover border"
                          style={{ borderColor: 'var(--border)' }}
                        />
                        <button
                          type="button"
                          onClick={() => removeFile(i)}
                          aria-label="Remove photo"
                          className="absolute right-1.5 top-1.5 rounded-full bg-black/70 p-1 text-white cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {step === 2 && (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-heading text-lg font-bold">2. AI Image Analysis</h2>
                    <p className="text-xs text-[var(--muted)] mt-0.5">
                      Run computer-vision detection on your primary photo to pre-fill attributes.
                    </p>
                  </div>
                  {previews.length > 0 && (
                    <button
                      type="button"
                      onClick={runAiScan}
                      disabled={scanning}
                      className="trace-btn-primary py-2 px-3.5 text-xs shrink-0"
                    >
                      <ScanEye className="h-4 w-4" />
                      {scanning ? 'Scanning...' : visionResult ? 'Re-Scan' : 'Scan Image'}
                    </button>
                  )}
                </div>

                {scanNotice && (
                  <div
                    className="rounded-xl border p-3 text-xs text-[var(--text)]"
                    style={{
                      borderColor: 'color-mix(in srgb, var(--warning) 45%, var(--border))',
                      backgroundColor: 'color-mix(in srgb, var(--warning) 9%, var(--surface))',
                    }}
                  >
                    {scanNotice}
                  </div>
                )}

                {previews[0] ? (
                  <VisionScannerOverlay
                    imageSrc={previews[0]}
                    scanning={scanning}
                    activeStageIndex={scanStageIdx}
                    boundingBoxes={visionResult?.bounding_boxes ?? []}
                  />
                ) : (
                  <p className="text-sm text-[var(--muted)]">
                    No photo attached. Click Continue to enter item details manually.
                  </p>
                )}

                {visionResult && (
                  <div
                    className="rounded-xl border p-4 text-xs space-y-1.5"
                    style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
                  >
                    <p className="font-semibold text-[var(--success)]">
                      Detected: {visionResult.object_type} ({visionResult.category})
                    </p>
                    <p>Colors: {visionResult.main_colors.join(', ') || 'Not identified'}</p>
                    <p>Brand/Model: {visionResult.brand_or_model}</p>
                  </div>
                )}
              </>
            )}

            {step === 3 && (
              <>
                <h2 className="font-heading text-lg font-bold">3. Confirm Attributes</h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="lost-title" className="block text-sm font-medium mb-1.5">
                      Item Title *
                    </label>
                    <input
                      id="lost-title"
                      required
                      minLength={3}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="trace-input"
                      placeholder="e.g. Silver MacBook Pro 14-inch"
                    />
                  </div>
                  <div>
                    <label htmlFor="lost-category" className="block text-sm font-medium mb-1.5">
                      Category *
                    </label>
                    <select
                      id="lost-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="trace-input"
                    >
                      {ITEM_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="lost-color" className="block text-sm font-medium mb-1.5">
                      Primary Colour *
                    </label>
                    <input
                      id="lost-color"
                      required
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="trace-input"
                      placeholder="e.g. Space Gray, Navy Blue"
                    />
                  </div>
                  <div>
                    <label htmlFor="lost-brand" className="block text-sm font-medium mb-1.5">
                      Brand (if reliably known)
                    </label>
                    <input
                      id="lost-brand"
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                      className="trace-input"
                      placeholder="e.g. Apple, Sony, Bellroy"
                    />
                  </div>
                </div>
              </>
            )}

            {step === 4 && (
              <>
                <h2 className="font-heading text-lg font-bold">4. Description &amp; Distinctive Marks</h2>
                <div>
                  <label htmlFor="lost-desc" className="block text-sm font-medium mb-1.5">
                    Detailed Description *
                  </label>
                  <textarea
                    id="lost-desc"
                    required
                    minLength={10}
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="trace-input"
                    placeholder="Describe model, size, sleeve/case, stickers, or wear..."
                  />
                </div>
                <div>
                  <label htmlFor="lost-features" className="block text-sm font-medium mb-1.5">
                    Distinctive Visible Characteristics
                  </label>
                  <input
                    id="lost-features"
                    value={distinctiveFeatures}
                    onChange={(e) => setDistinctiveFeatures(e.target.value)}
                    className="trace-input"
                    placeholder="e.g. Scratch on bottom-left corner, blue lanyard attached"
                  />
                </div>
              </>
            )}

            {step === 5 && (
              <>
                <h2 className="font-heading text-lg font-bold">5. Location &amp; Date</h2>
                <div>
                  <label htmlFor="lost-location" className="block text-sm font-medium mb-1.5">
                    Last Seen Location *
                  </label>
                  <input
                    id="lost-location"
                    required
                    value={lastSeenLocation}
                    onChange={(e) => setLastSeenLocation(e.target.value)}
                    className="trace-input"
                    placeholder="e.g. Science Library 2nd Floor"
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="lost-date" className="block text-sm font-medium mb-1.5">
                      Date Lost *
                    </label>
                    <input
                      id="lost-date"
                      type="date"
                      required
                      value={dateLost}
                      onChange={(e) => setDateLost(e.target.value)}
                      className="trace-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="lost-time" className="block text-sm font-medium mb-1.5">
                      Approximate Time
                    </label>
                    <input
                      id="lost-time"
                      value={approximateTime}
                      onChange={(e) => setApproximateTime(e.target.value)}
                      className="trace-input"
                      placeholder="e.g. ~2:30 PM"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="lost-contact" className="block text-sm font-medium mb-1.5">
                    Preferred Contact Method
                  </label>
                  <select
                    id="lost-contact"
                    value={contactMethod}
                    onChange={(e) =>
                      setContactMethod(e.target.value as 'in_app_messaging' | 'mediated_handoff')
                    }
                    className="trace-input"
                  >
                    <option value="in_app_messaging">In-App Safe Messaging</option>
                    <option value="mediated_handoff">Mediated Venue / Admin Handoff</option>
                  </select>
                </div>
              </>
            )}

            {step === 6 && (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-heading text-lg font-bold">6. Private Ownership Attributes</h2>
                    <p className="text-xs text-[var(--muted)] mt-0.5">
                      Never included in public AI analysis or Explorer results.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPrivateAttrs((prev) => [
                        ...prev,
                        {
                          attribute_key: `detail_${prev.length + 1}`,
                          question_prompt: 'Private detail',
                          expected_answer: '',
                        },
                      ])
                    }
                    className="trace-btn-secondary py-1.5 px-3 text-xs shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                </div>

                {privateAttrs.map((attr, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                      value={attr.attribute_key}
                      onChange={(e) =>
                        setPrivateAttrs((prev) =>
                          prev.map((p, i) =>
                            i === idx ? { ...p, attribute_key: e.target.value } : p
                          )
                        )
                      }
                      placeholder="Label (e.g. Serial Suffix)"
                      className="trace-input sm:col-span-4"
                    />
                    <input
                      value={attr.expected_answer}
                      onChange={(e) =>
                        setPrivateAttrs((prev) =>
                          prev.map((p, i) =>
                            i === idx ? { ...p, expected_answer: e.target.value } : p
                          )
                        )
                      }
                      placeholder="Private identifying value"
                      className="trace-input sm:col-span-7"
                    />
                    <button
                      type="button"
                      onClick={() => setPrivateAttrs((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove private detail"
                      className="p-2 text-[var(--danger)] hover:opacity-80 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </>
            )}

            {step === 7 && (
              <>
                <h2 className="font-heading text-lg font-bold">7. Review &amp; Submit</h2>
                <div className="rounded-xl border divide-y text-sm" style={{ borderColor: 'var(--border)' }}>
                  <div className="p-3.5 flex justify-between gap-4">
                    <span className="text-[var(--muted)]">Item</span>
                    <span className="font-semibold text-right">{title} ({category})</span>
                  </div>
                  <div className="p-3.5 flex justify-between gap-4">
                    <span className="text-[var(--muted)]">Colour &amp; Brand</span>
                    <span className="font-medium text-right">{color}{brand ? ` · ${brand}` : ''}</span>
                  </div>
                  <div className="p-3.5 flex justify-between gap-4">
                    <span className="text-[var(--muted)]">Location &amp; Date</span>
                    <span className="font-medium text-right">{lastSeenLocation} · {dateLost}</span>
                  </div>
                  <div className="p-3.5 flex justify-between gap-4">
                    <span className="text-[var(--muted)]">Photos Attached</span>
                    <span className="font-medium">{files.length}</span>
                  </div>
                  <div className="p-3.5 space-y-1">
                    <span className="text-xs text-[var(--muted)]">Description</span>
                    <p className="text-sm">{description}</p>
                  </div>
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>

        <div className="flex items-center justify-between pt-4 border-t" style={{ borderColor: 'var(--border)' }}>
          <button
            type="button"
            onClick={() => {
              if (step === 3 && files.length === 0) setStep(1);
              else setStep((s) => Math.max(1, s - 1));
            }}
            disabled={step === 1}
            className="trace-btn-secondary"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </button>

          {step < 7 ? (
            <button type="button" onClick={goNext} className="trace-btn-primary">
              Continue <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button type="submit" disabled={submitting} className="trace-btn-primary">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? 'Save & Re-Evaluate Matches' : 'Submit Lost Report'}
            </button>
          )}
        </div>
      </form>
    </ReportStudioShell>
  );
}
