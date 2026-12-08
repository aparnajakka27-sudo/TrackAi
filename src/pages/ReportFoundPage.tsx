import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  CUSTODY_STATUS_LABELS,
  CUSTODY_STATUSES,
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
  EyeOff,
  ImagePlus,
  Loader2,
  Plus,
  ScanEye,
  Trash2,
  X,
} from 'lucide-react';
import type {
  FoundReport,
  PrivateItemAttributeInput,
  VisionAnalysisResult,
} from '@shared/types';

const STEPS = [
  { id: 1, label: 'Upload Image' },
  { id: 2, label: 'AI Analysis' },
  { id: 3, label: 'Attributes' },
  { id: 4, label: 'Public Notes' },
  { id: 5, label: 'Location & Custody' },
  { id: 6, label: 'Private Lock' },
  { id: 7, label: 'Review & Submit' },
];

export function ReportFoundPage() {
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
  const [publicDescription, setPublicDescription] = useState(
    navState?.prefillVision?.public_summary || ''
  );
  const [color, setColor] = useState(navState?.prefillVision?.main_colors?.[0] || '');
  const [appearanceNotes, setAppearanceNotes] = useState(
    navState?.prefillVision?.shape_and_appearance || ''
  );
  const [foundLocation, setFoundLocation] = useState('');
  const [dateFound, setDateFound] = useState(new Date().toISOString().slice(0, 10));
  const [approximateTime, setApproximateTime] = useState('');
  const [custodyStatus, setCustodyStatus] = useState<string>(CUSTODY_STATUSES[0]);
  const [safeContact, setSafeContact] = useState<'in_app_messaging' | 'mediated_handoff'>(
    'in_app_messaging'
  );

  const [privateAttrs, setPrivateAttrs] = useState<PrivateItemAttributeInput[]>([
    {
      attribute_key: 'hidden_mark_or_contents',
      question_prompt:
        'Describe a private detail, engraving, sticker, or item inside that is not shown publicly.',
      expected_answer: '',
      hint: 'Check inner pocket, engraving, or lock-screen photo',
    },
  ]);

  const [files, setFiles] = useState<File[]>(
    navState?.prefillFile ? [navState.prefillFile] : []
  );
  const [previews, setPreviews] = useState<string[]>(
    navState?.prefillFile ? [URL.createObjectURL(navState.prefillFile)] : []
  );
  const [dragActive, setDragActive] = useState(false);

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
    apiRequest<FoundReport>(`/reports/found/${id}`)
      .then((r) => {
        setTitle(r.title);
        setCategory(r.category);
        setPublicDescription(r.public_description);
        setColor(r.color);
        setAppearanceNotes(r.appearance_notes || '');
        setFoundLocation(r.found_location);
        setDateFound(r.date_found);
        setApproximateTime(r.approximate_time || '');
        setCustodyStatus(r.custody_status);
        setSafeContact(r.safe_contact_preference);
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
      if (!appearanceNotes) setAppearanceNotes(res.shape_and_appearance);
      if (!publicDescription) setPublicDescription(res.public_summary);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'GEMINI_NOT_CONFIGURED') {
        setScanNotice(
          'GEMINI_API_KEY is not configured on the server. Continue and enter public details manually.'
        );
      } else {
        setScanNotice(
          err instanceof Error
            ? `${err.message} Continue manually.`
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
        setError('Please enter a public title (at least 3 characters).');
        return false;
      }
      if (color.trim().length < 2) {
        setError('Please specify the general colour.');
        return false;
      }
    }
    if (s === 4 && publicDescription.trim().length < 10) {
      setError('Please enter a public description (at least 10 characters).');
      return false;
    }
    if (s === 5) {
      if (foundLocation.trim().length < 2) {
        setError('Please enter where the item was found.');
        return false;
      }
      const dateCheck = validateReportDate(dateFound);
      if (!dateCheck.valid) {
        setError(dateCheck.error || 'Please select a valid date found.');
        return false;
      }
    }
    if (s === 6) {
      const validPrivate = privateAttrs.filter(
        (p) => p.expected_answer.trim().length > 0 && p.question_prompt.trim().length >= 5
      );
      if (validPrivate.length === 0) {
        setError(
          'At least one private verification question and expected answer is required to protect ownership.'
        );
        return false;
      }
    }
    return true;
  };

  const goNext = () => {
    if (validateStep(step)) {
      if (step === 1 && files.length === 0) setStep(3);
      else setStep((s) => Math.min(7, s + 1));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!validateStep(3) || !validateStep(4) || !validateStep(5) || !validateStep(6)) return;

    const validPrivate = privateAttrs.filter(
      (p) => p.expected_answer.trim().length > 0 && p.question_prompt.trim().length >= 5
    );

    setError(null);
    setSuccess(null);
    setSubmitting(true);

    try {
      const payload = {
        title: title.trim(),
        category,
        public_description: publicDescription.trim(),
        color: color.trim(),
        appearance_notes: appearanceNotes.trim() || null,
        found_location: foundLocation.trim(),
        date_found: dateFound,
        approximate_time: approximateTime.trim() || null,
        custody_status: custodyStatus,
        safe_contact_preference: safeContact,
        private_attributes: validPrivate,
      };

      let reportId = id;
      let matchesFound = 0;

      if (isEditing && id) {
        await apiRequest(`/reports/found/${id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        const res = await apiRequest<{ report: FoundReport; matchesFound: number }>(
          '/reports/found',
          {
            method: 'POST',
            body: JSON.stringify(payload),
          }
        );
        reportId = res.report.id;
        matchesFound = res.matchesFound;
      }

      if (reportId && files.length > 0) {
        for (let i = 0; i < files.length; i++) {
          const fd = new FormData();
          fd.append('image', files[i]);
          fd.append('report_type', 'found');
          fd.append('report_id', reportId);
          fd.append('is_primary', String(i === 0));
          await apiRequest('/uploads/image', { method: 'POST', body: fd });
        }
      }

      setSuccess(
        isEditing
          ? 'Found report updated safely.'
          : `Found item reported! Private attributes & photos are locked (${matchesFound} potential match(es) detected).`
      );
      setTimeout(() => navigate('/my-reports'), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit found report.');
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
      variant="found"
      eyebrow="Found Item Intake · Privacy-Protected"
      heading={isEditing ? 'Edit Found Item Report' : 'Report a Found Item'}
      step={step}
      steps={STEPS}
      canJumpToStep={(stepId) => isEditing || stepId < step}
      onSelectStep={(stepId) => setStep(stepId)}
      sidebarNote="Found photos and private ownership verification answers are encrypted in the private vault and never exposed to unverified claimants."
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
                <h2 className="font-heading text-lg font-bold">1. Upload Found Item Photo</h2>
                <p className="text-xs text-[var(--muted)]">
                  Found photos are stored privately and never shown to claimants before verification is approved. Avoid photographing personal ID numbers.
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
                    borderColor: dragActive ? 'var(--accent)' : 'var(--border)',
                    backgroundColor: dragActive
                      ? 'var(--surface-muted)'
                      : 'var(--surface-subtle)',
                  }}
                >
                  <ImagePlus className="h-7 w-7 text-[var(--accent)]" />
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
                      Extracts only safe public visual attributes; private verification attributes are configured in Step 6.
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
                    className="rounded-xl border p-3 text-xs"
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
                    No photo attached. Click Continue to enter public details manually.
                  </p>
                )}
              </>
            )}

            {step === 3 && (
              <>
                <h2 className="font-heading text-lg font-bold">3. Confirm Public Attributes</h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="found-title" className="block text-sm font-medium mb-1.5">
                      Public Title *
                    </label>
                    <input
                      id="found-title"
                      required
                      minLength={3}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="trace-input"
                      placeholder="e.g. Black Leather Wallet (Public summary)"
                    />
                  </div>
                  <div>
                    <label htmlFor="found-category" className="block text-sm font-medium mb-1.5">
                      Category *
                    </label>
                    <select
                      id="found-category"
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
                    <label htmlFor="found-color" className="block text-sm font-medium mb-1.5">
                      General Colour *
                    </label>
                    <input
                      id="found-color"
                      required
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="trace-input"
                      placeholder="e.g. Matte Black"
                    />
                  </div>
                  <div>
                    <label htmlFor="found-appearance" className="block text-sm font-medium mb-1.5">
                      General Appearance
                    </label>
                    <input
                      id="found-appearance"
                      value={appearanceNotes}
                      onChange={(e) => setAppearanceNotes(e.target.value)}
                      className="trace-input"
                      placeholder="e.g. Medium size, worn edges"
                    />
                  </div>
                </div>
              </>
            )}

            {step === 4 && (
              <>
                <h2 className="font-heading text-lg font-bold">4. Public Description</h2>
                <p className="text-xs text-[var(--muted)]">
                  Do NOT reveal secret serial numbers, names on IDs, or inner contents here.
                </p>
                <div>
                  <label htmlFor="found-desc" className="block text-sm font-medium mb-1.5">
                    Public Description *
                  </label>
                  <textarea
                    id="found-desc"
                    required
                    minLength={10}
                    rows={4}
                    value={publicDescription}
                    onChange={(e) => setPublicDescription(e.target.value)}
                    className="trace-input"
                    placeholder="General outer appearance without exposing secret attributes..."
                  />
                </div>
              </>
            )}

            {step === 5 && (
              <>
                <h2 className="font-heading text-lg font-bold">5. Location, Date &amp; Custody</h2>
                <div>
                  <label htmlFor="found-location" className="block text-sm font-medium mb-1.5">
                    Found Location *
                  </label>
                  <input
                    id="found-location"
                    required
                    value={foundLocation}
                    onChange={(e) => setFoundLocation(e.target.value)}
                    className="trace-input"
                    placeholder="e.g. Student Union Cafeteria"
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="found-date" className="block text-sm font-medium mb-1.5">
                      Date Found *
                    </label>
                    <input
                      id="found-date"
                      type="date"
                      required
                      value={dateFound}
                      onChange={(e) => setDateFound(e.target.value)}
                      className="trace-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="found-time" className="block text-sm font-medium mb-1.5">
                      Approximate Time
                    </label>
                    <input
                      id="found-time"
                      value={approximateTime}
                      onChange={(e) => setApproximateTime(e.target.value)}
                      className="trace-input"
                      placeholder="e.g. ~4:00 PM"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="found-custody" className="block text-sm font-medium mb-1.5">
                      Current Custody Status *
                    </label>
                    <select
                      id="found-custody"
                      value={custodyStatus}
                      onChange={(e) => setCustodyStatus(e.target.value)}
                      className="trace-input"
                    >
                      {CUSTODY_STATUSES.map((c) => (
                        <option key={c} value={c}>
                          {CUSTODY_STATUS_LABELS[c]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="found-contact" className="block text-sm font-medium mb-1.5">
                      Safe Contact Preference *
                    </label>
                    <select
                      id="found-contact"
                      value={safeContact}
                      onChange={(e) =>
                        setSafeContact(e.target.value as 'in_app_messaging' | 'mediated_handoff')
                      }
                      className="trace-input"
                    >
                      <option value="in_app_messaging">In-App Safe Messaging</option>
                      <option value="mediated_handoff">Mediated Venue / Admin Handoff</option>
                    </select>
                  </div>
                </div>
              </>
            )}

            {step === 6 && (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-heading text-lg font-bold flex items-center gap-2">
                      <EyeOff className="h-5 w-5 text-[var(--primary)]" />
                      6. Private Ownership Verification Prompts
                    </h2>
                    <p className="text-xs text-[var(--muted)] mt-0.5">
                      Claimants see only the question prompt—never your expected answer.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPrivateAttrs((prev) => [
                        ...prev,
                        {
                          attribute_key: `attribute_${prev.length + 1}`,
                          question_prompt: '',
                          expected_answer: '',
                          hint: '',
                        },
                      ])
                    }
                    className="trace-btn-secondary py-1.5 px-3 text-xs shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Question
                  </button>
                </div>

                {privateAttrs.map((attr, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border p-4 space-y-3"
                    style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--primary)]">
                        Verification Question #{idx + 1}
                      </span>
                      {privateAttrs.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setPrivateAttrs((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-xs text-[var(--danger)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </button>
                      )}
                    </div>

                    <input
                      required
                      minLength={5}
                      value={attr.question_prompt}
                      onChange={(e) =>
                        setPrivateAttrs((prev) =>
                          prev.map((p, i) =>
                            i === idx ? { ...p, question_prompt: e.target.value } : p
                          )
                        )
                      }
                      className="trace-input"
                      placeholder="Question shown to claimant (e.g. Which bank card is inside?)"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        required
                        value={attr.expected_answer}
                        onChange={(e) =>
                          setPrivateAttrs((prev) =>
                            prev.map((p, i) =>
                              i === idx ? { ...p, expected_answer: e.target.value } : p
                            )
                          )
                        }
                        className="trace-input"
                        placeholder="Expected secret answer (strictly private)"
                      />
                      <input
                        value={attr.hint || ''}
                        onChange={(e) =>
                          setPrivateAttrs((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, hint: e.target.value } : p))
                          )
                        }
                        className="trace-input"
                        placeholder="Optional non-spoiling hint"
                      />
                    </div>
                  </div>
                ))}
              </>
            )}

            {step === 7 && (
              <>
                <h2 className="font-heading text-lg font-bold">7. Review &amp; Submit</h2>
                <div className="rounded-xl border divide-y text-sm" style={{ borderColor: 'var(--border)' }}>
                  <div className="p-3.5 flex justify-between gap-4">
                    <span className="text-[var(--muted)]">Public Title</span>
                    <span className="font-semibold text-right">{title} ({category})</span>
                  </div>
                  <div className="p-3.5 flex justify-between gap-4">
                    <span className="text-[var(--muted)]">Found Location &amp; Date</span>
                    <span className="font-medium text-right">{foundLocation} · {dateFound}</span>
                  </div>
                  <div className="p-3.5 flex justify-between gap-4">
                    <span className="text-[var(--muted)]">Custody</span>
                    <span className="font-medium text-right">
                      {CUSTODY_STATUS_LABELS[custodyStatus as keyof typeof CUSTODY_STATUS_LABELS]}
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between gap-4">
                    <span className="text-[var(--muted)]">Private Verification Questions</span>
                    <span className="font-semibold text-[var(--success)]">
                      {privateAttrs.filter((p) => p.expected_answer.trim().length > 0).length} configured
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between gap-4">
                    <span className="text-[var(--muted)]">Private Photos Attached</span>
                    <span className="font-medium">{files.length}</span>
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
              {isEditing ? 'Save Found Report' : 'Submit Found Report'}
            </button>
          )}
        </div>
      </form>
    </ReportStudioShell>
  );
}
