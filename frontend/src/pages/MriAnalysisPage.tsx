import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileUp,
  Layers,
  Trash2,
} from 'lucide-react';
import { BackendStatusBanner } from '../components/BackendStatusBanner';
import { BeatingHeartIcon } from '../components/BeatingHeartIcon';
import { CardioApiError, segmentMri } from '../services/cardioApi';
import {
  ACCEPTED_MRI_EXTENSIONS,
  isValidHdf5FileName,
  MRI_SEGMENTATION_CLASSES,
  type HealthResponse,
  type MriSegmentationResult,
  type MriSlicePayload,
} from '../utils/apiParsers';
import type { PageId } from '../components/Navbar';

interface MriAnalysisPageProps {
  health: HealthResponse | null;
  checkingHealth: boolean;
  healthError: string | null;
  onRefreshHealth: () => void;
  mriFile: File | null;
  onMriFileChange: (file: File | null) => void;
  mriResult: MriSegmentationResult | null;
  onMriResultChange: (res: MriSegmentationResult | null) => void;
  onNavigate: (page: PageId) => void;
}

const CLASS_STYLE_BY_ID: Record<number, { short: string; color: string; border: string; note: string }> = {
  0: { short: 'BG', color: '#0D1B2A', border: '#2D435C', note: 'Non-cardiac tissue and background' },
  1: { short: 'RV', color: '#4D9E9B', border: '#87C4C1', note: 'Right ventricle cavity' },
  2: { short: 'MYO', color: '#EE6F68', border: '#F58D84', note: 'Myocardium wall' },
  3: { short: 'LV', color: '#F4B6C2', border: '#FCEBEF', note: 'Left ventricle cavity' },
};

const LEGEND_CLASSES = MRI_SEGMENTATION_CLASSES.map((cls) => ({
  id: cls.id,
  name: cls.name,
  ...CLASS_STYLE_BY_ID[cls.id],
}));

const MASK_RGBA: Record<number, [number, number, number, number]> = {
  0: [13, 27, 42, 0],
  1: [77, 158, 155, 220], // RV - muted teal
  2: [238, 111, 104, 230], // MYO - coral
  3: [244, 182, 194, 220], // LV - blush pink
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function drawMatrixToCanvas(
  canvas: HTMLCanvasElement,
  imageMatrix: number[][] | null,
  maskMatrix: number[][] | null,
  showOverlay: boolean,
  overlayOpacity: number,
) {
  const src = imageMatrix ?? maskMatrix;
  if (!src || src.length === 0 || src[0].length === 0) return;

  const h = src.length;
  const w = src[0].length;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const imgData = ctx.createImageData(w, h);
  let minVal = Infinity;
  let maxVal = -Infinity;
  if (imageMatrix) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const v = imageMatrix[y][x];
        if (v < minVal) minVal = v;
        if (v > maxVal) maxVal = v;
      }
    }
  }
  const range = maxVal > minVal ? maxVal - minVal : 1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      let r = 13;
      let g = 27;
      let b = 42;
      if (imageMatrix) {
        const norm = Math.round(((imageMatrix[y][x] - minVal) / range) * 255);
        r = norm;
        g = norm;
        b = norm;
      }
      if (showOverlay && maskMatrix && maskMatrix[y] && maskMatrix[y][x] !== undefined) {
        const cls = Math.round(maskMatrix[y][x]);
        const rgba = MASK_RGBA[cls];
        if (rgba && rgba[3] > 0) {
          const alpha = (rgba[3] / 255) * overlayOpacity;
          r = Math.round(r * (1 - alpha) + rgba[0] * alpha);
          g = Math.round(g * (1 - alpha) + rgba[1] * alpha);
          b = Math.round(b * (1 - alpha) + rgba[2] * alpha);
        }
      }
      imgData.data[idx] = r;
      imgData.data[idx + 1] = g;
      imgData.data[idx + 2] = b;
      imgData.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

export function MriAnalysisPage({
  health,
  checkingHealth,
  healthError,
  onRefreshHealth,
  mriFile,
  onMriFileChange,
  mriResult,
  onMriResultChange,
  onNavigate,
}: MriAnalysisPageProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const galleryCanvasRefs = useRef<Map<string, HTMLCanvasElement>>(new Map());

  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sliceIndex, setSliceIndex] = useState(0);
  const [showOverlay, setShowOverlay] = useState(true);
  const [overlayOpacity, setOverlayOpacity] = useState(0.62);
  const [hoverInfo, setHoverInfo] = useState<{ x: number; y: number; label: string } | null>(null);

  const slices: MriSlicePayload[] = mriResult?.slices ?? [];
  const activeSlice = slices[sliceIndex] ?? null;

  useEffect(() => {
    setSliceIndex(0);
  }, [mriResult]);

  useEffect(() => {
    if (!activeSlice || !canvasRef.current) return;
    if (activeSlice.imageMatrix || activeSlice.maskMatrix) {
      drawMatrixToCanvas(
        canvasRef.current,
        activeSlice.imageMatrix,
        activeSlice.maskMatrix,
        showOverlay,
        overlayOpacity,
      );
    }
  }, [activeSlice, showOverlay, overlayOpacity]);

  useEffect(() => {
    mriResult?.slices.forEach((slice, index) => {
      const originalCanvas = galleryCanvasRefs.current.get(`original-${index}`);
      if (originalCanvas && slice.imageMatrix) {
        drawMatrixToCanvas(originalCanvas, slice.imageMatrix, null, false, overlayOpacity);
      }

      const overlayCanvas = galleryCanvasRefs.current.get(`overlay-${index}`);
      if (overlayCanvas && slice.maskMatrix) {
        drawMatrixToCanvas(
          overlayCanvas,
          slice.imageMatrix,
          slice.maskMatrix,
          showOverlay,
          overlayOpacity,
        );
      }
    });
  }, [mriResult, showOverlay, overlayOpacity]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (slices.length <= 1) return;
      if (e.key === 'ArrowLeft') setSliceIndex((i) => Math.max(0, i - 1));
      if (e.key === 'ArrowRight') setSliceIndex((i) => Math.min(slices.length - 1, i + 1));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [slices.length]);

  const hasVisualPreviews = Boolean(mriResult && mriResult.hasVisualPreviews && activeSlice);

  const validateAndAcceptFile = (file: File) => {
    if (!isValidHdf5FileName(file.name)) {
      setError(
        `Unsupported file format. Upload only ${ACCEPTED_MRI_EXTENSIONS.join(' or ')} files containing a 3D MRI volume with an HDF5 dataset named "image".`,
      );
      return;
    }
    setError(null);
    onMriFileChange(file);
    onMriResultChange(null);
  };

  const handleRunSegmentation = async () => {
    if (!mriFile) {
      setError('Please upload a cardiac MRI file first.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const result = await segmentMri(mriFile);
      onMriResultChange(result);
    } catch (err) {
      setError(
        err instanceof CardioApiError
          ? err.message
          : 'Failed to communicate with POST /api/mri/segment.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCanvasHover = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!activeSlice?.maskMatrix || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const mx = Math.floor(((e.clientX - rect.left) / rect.width) * activeSlice.maskMatrix[0].length);
    const my = Math.floor(((e.clientY - rect.top) / rect.height) * activeSlice.maskMatrix.length);
    const row = activeSlice.maskMatrix[my];
    if (!row || row[mx] === undefined) return;
    const clsId = Math.round(row[mx]);
    const match = LEGEND_CLASSES.find((c) => c.id === clsId);
    setHoverInfo({ x: mx, y: my, label: match ? match.name : `Class ${clsId}` });
  };

  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 py-10 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#397D7A]">
            <Layers className="w-4 h-4" aria-hidden="true" />
            <span>ACDC Cardiac MRI Segmentation</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-medium text-[#0D1B2A] tracking-tight">
            MRI Analysis
          </h1>
          <p className="text-sm sm:text-base text-[#4C6278] leading-relaxed">
            Upload an HDF5 cardiac MRI file (<span className="font-mono text-xs text-[#0D1B2A]">.h5</span>{' '}
            or <span className="font-mono text-xs text-[#0D1B2A]">.hdf5</span>) containing a 3D
            volume with a dataset named <span className="font-mono text-xs text-[#0D1B2A]">image</span>{' '}
            for segmentation via{' '}
            <span className="font-mono text-xs text-[#0D1B2A] whitespace-nowrap">POST /api/mri/segment</span>.
            The U-Net identifies Background, Right ventricle cavity, Myocardium, and Left ventricle
            cavity — anatomical segmentation only, not disease detection.
          </p>
        </div>
      </div>

      <BackendStatusBanner
        health={health}
        checking={checkingHealth}
        error={healthError}
        onRefresh={onRefreshHealth}
        compact
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Upload + Legend + Controls */}
        <div className="lg:col-span-4 space-y-6">
          <section className="rounded-3xl bg-white border border-[#E8DFD6] p-6 space-y-4">
            <h2 className="text-lg font-display font-medium text-[#0D1B2A]">Upload MRI Volume</h2>

            <input
              ref={inputRef}
              type="file"
              accept=".h5,.hdf5"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) validateAndAcceptFile(file);
              }}
            />

            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) validateAndAcceptFile(file);
              }}
              className={`w-full rounded-2xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer ${
                dragging
                  ? 'border-[#4D9E9B] bg-[#EEF7F6]'
                  : 'border-[#DDD3C8] bg-[#FAF7F4] hover:border-[#4D9E9B]/70'
              }`}
            >
              <div className="mx-auto w-11 h-11 rounded-2xl bg-[#E8F4F3] text-[#397D7A] flex items-center justify-center mb-3">
                <FileUp className="w-5 h-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-[#0D1B2A]">
                {mriFile ? 'Replace HDF5 file' : 'Choose HDF5 file'}
              </p>
              <p className="text-xs text-[#5E7388] mt-1">
                Drag and drop or click to browse
              </p>
              <p className="text-[11px] font-mono text-[#7A6B63] mt-2">
                Accepted: {ACCEPTED_MRI_EXTENSIONS.join(' · ')}
              </p>
            </button>

            <p className="text-[11px] text-[#5E7388] leading-relaxed rounded-xl bg-[#FAF7F4] border border-[#ECE4DC] px-3.5 py-2.5">
              Accepted formats: <span className="font-mono text-[#0D1B2A]">.h5</span> and{' '}
              <span className="font-mono text-[#0D1B2A]">.hdf5</span> only. The file must contain a
              three-dimensional MRI volume with an HDF5 dataset named{' '}
              <span className="font-mono text-[#0D1B2A]">image</span>.
            </p>

            {mriFile && (
              <div className="rounded-2xl bg-[#F5EFE9] border border-[#E5DBD1] p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0D1B2A] truncate">{mriFile.name}</p>
                  <p className="text-[11px] font-mono text-[#5E7388]">
                    {formatFileSize(mriFile.size)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onMriFileChange(null);
                    onMriResultChange(null);
                    setError(null);
                  }}
                  aria-label="Remove selected MRI file"
                  className="p-2 rounded-xl text-[#5E7388] hover:text-[#D9524C] hover:bg-white transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-2xl bg-[#FFF4F4] border border-[#F2C3CA] p-3.5 flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-[#D9524C] shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-xs text-[#5E3A3E] leading-relaxed">{error}</p>
              </div>
            )}

            <button
              type="button"
              onClick={handleRunSegmentation}
              disabled={!mriFile || submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full text-sm font-semibold text-white bg-[#0D1B2A] hover:bg-[#16283D] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting ? (
                <>
                  <BeatingHeartIcon size={18} tone="coral" />
                  <span>Segmenting MRI Slices…</span>
                </>
              ) : (
                <>
                  <span>Run U-Net Segmentation</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>
          </section>

          {/* 4-Class Segmentation Legend */}
          <section className="rounded-3xl bg-white border border-[#E8DFD6] p-6 space-y-4">
            <h2 className="text-lg font-display font-medium text-[#0D1B2A]">
              Segmentation Legend
            </h2>
            <ul className="space-y-3">
              {LEGEND_CLASSES.map((cls) => (
                <li key={cls.id} className="flex items-start gap-3">
                  <span
                    className="w-4 h-4 rounded-md shrink-0 mt-0.5 border"
                    style={{ backgroundColor: cls.color, borderColor: cls.border }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#0D1B2A]">
                      <span>{cls.id}: {cls.name}</span>
                      <span className="font-mono font-normal text-[#7A6B63]">({cls.short})</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Right: MRI Viewer & Honest API Summary */}
        <section className="lg:col-span-8 rounded-3xl bg-[#0D1B2A] text-[#FAF7F4] p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <h2 className="text-xl font-display font-medium text-[#FDFBFA]">
                {hasVisualPreviews
                  ? 'MRI Slice Preview'
                  : mriResult
                    ? 'Segmentation Summary'
                    : 'Short-Axis Viewer Stage'}
              </h2>
              <p className="text-xs text-[#9FB2C6] mt-0.5">
                {hasVisualPreviews
                  ? `${mriResult?.filename ?? mriFile?.name ?? 'Uploaded volume'} · Slice ${sliceIndex + 1} of ${slices.length}`
                  : mriResult
                    ? `${mriResult.filename ?? mriFile?.name ?? 'Uploaded HDF5 volume'} · Summary returned by backend`
                    : 'Waiting for segmentation output from your FastAPI U-Net backend'}
              </p>
            </div>

            {hasVisualPreviews && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowOverlay((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-[#16283D] hover:bg-[#233B56] border border-white/10 transition-colors cursor-pointer"
                >
                  {showOverlay ? (
                    <Eye className="w-3.5 h-3.5 text-[#F4B6C2]" aria-hidden="true" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-[#9FB2C6]" aria-hidden="true" />
                  )}
                  <span>{showOverlay ? 'Overlay On' : 'Overlay Off'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Preview Canvas Area */}
          <div className="relative rounded-2xl overflow-hidden bg-[#09131E] border border-white/10 min-h-[300px] flex items-center justify-center">
            {submitting && (
              <div className="text-center space-y-3 p-8">
                <BeatingHeartIcon size={38} tone="coral" className="mx-auto" />
                <p className="text-sm font-medium text-[#FCEBEF]">Processing HDF5 cardiac volume…</p>
                <p className="text-xs text-[#8FA5BC]">
                  Sending file to POST /api/mri/segment
                </p>
              </div>
            )}

            {!submitting && hasVisualPreviews && activeSlice && (
              <>
                {activeSlice.imageMatrix || activeSlice.maskMatrix ? (
                  <canvas
                    ref={canvasRef}
                    onMouseMove={handleCanvasHover}
                    onMouseLeave={() => setHoverInfo(null)}
                    className="w-full max-h-[460px] object-contain cursor-crosshair"
                    style={{ imageRendering: 'pixelated' }}
                  />
                ) : (
                  <div className="relative w-full h-full flex items-center justify-center bg-[#09131E]">
                    {activeSlice.imageUrl && (
                      <img
                        src={activeSlice.imageUrl}
                        alt={`Cardiac MRI slice ${sliceIndex + 1}`}
                        className="max-h-[460px] w-auto object-contain"
                      />
                    )}
                    {showOverlay && activeSlice.overlayUrl && (
                      <img
                        src={activeSlice.overlayUrl}
                        alt={`Segmentation overlay for slice ${sliceIndex + 1}`}
                        style={{ opacity: overlayOpacity }}
                        className="absolute inset-0 m-auto max-h-[460px] w-auto object-contain pointer-events-none"
                      />
                    )}
                  </div>
                )}

                {hoverInfo && (
                  <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-xl bg-[#0D1B2A]/90 border border-white/15 text-xs font-mono text-[#FCEBEF]">
                    ({hoverInfo.x}, {hoverInfo.y}) · {hoverInfo.label}
                  </div>
                )}
              </>
            )}

            {!submitting && mriResult && !hasVisualPreviews && (
              <div className="w-full p-8 sm:p-10 text-center space-y-3">
                <div className="mx-auto w-12 h-12 rounded-2xl bg-[#16283D] border border-white/10 text-[#87C4C1] flex items-center justify-center">
                  <Layers className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-1.5 max-w-lg mx-auto">
                  <p className="text-sm font-medium text-[#FDFBFA]">
                    Visual previews are not currently provided by the backend
                  </p>
                  <p className="text-xs text-[#9FB2C6] leading-relaxed">
                    The response from <span className="font-mono text-[#FCEBEF]">POST /api/mri/segment</span>{' '}
                    did not include original MRI slice images or predicted mask arrays. No images,
                    masks, overlays, or slice navigation controls are fabricated—only the summary
                    values returned by the API are shown below.
                  </p>
                </div>
              </div>
            )}

            {!submitting && !mriResult && (
              <div className="w-full p-8 sm:p-10 flex flex-col items-center justify-center text-center gap-5">
                <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10">
                  <img
                    src="/src/assets/images/cardiac_mri_study_1798710250729.jpg"
                    alt="Translucent glass short-axis cardiac MRI slice plates illustrating the viewer layout"
                    referrerPolicy="no-referrer"
                    className="w-full h-52 object-cover opacity-85"
                  />
                </div>
                <div className="space-y-1.5 max-w-md">
                  <p className="text-sm font-medium text-[#FDFBFA]">
                    No segmentation result loaded yet
                  </p>
                  <p className="text-xs text-[#9FB2C6] leading-relaxed">
                    Above is an illustrative studio graphic only — never a patient scan or model
                    output. Upload a <span className="font-mono text-[#FCEBEF]">.h5</span> or{' '}
                    <span className="font-mono text-[#FCEBEF]">.hdf5</span> volume with dataset{' '}
                    <span className="font-mono text-[#FCEBEF]">image</span> to request real output
                    from your FastAPI backend.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Slice Scrubber & Overlay Opacity Controls (rendered ONLY when backend supplies image/mask data) */}
          {hasVisualPreviews && (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center pt-1">
              <div className="sm:col-span-7 flex items-center gap-3">
                <button
                  type="button"
                  disabled={slices.length <= 1 || sliceIndex === 0}
                  onClick={() => setSliceIndex((i) => Math.max(0, i - 1))}
                  aria-label="Previous slice"
                  className="w-9 h-9 rounded-xl bg-[#16283D] hover:bg-[#233B56] disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div className="flex-1 space-y-1">
                  <div className="flex justify-between text-[11px] font-mono text-[#9FB2C6]">
                    <span>Slice Navigation</span>
                    <span className="tabular-nums">
                      {sliceIndex + 1} / {slices.length}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, slices.length - 1)}
                    value={sliceIndex}
                    disabled={slices.length <= 1}
                    onChange={(e) => setSliceIndex(Number(e.target.value))}
                    aria-label="MRI slice index"
                    className="w-full accent-[#F4B6C2] disabled:opacity-35 cursor-pointer"
                  />
                </div>

                <button
                  type="button"
                  disabled={slices.length <= 1 || sliceIndex >= slices.length - 1}
                  onClick={() => setSliceIndex((i) => Math.min(slices.length - 1, i + 1))}
                  aria-label="Next slice"
                  className="w-9 h-9 rounded-xl bg-[#16283D] hover:bg-[#233B56] disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="sm:col-span-5 space-y-1">
                <div className="flex justify-between text-[11px] font-mono text-[#9FB2C6]">
                  <span>Overlay Opacity</span>
                  <span className="tabular-nums">{Math.round(overlayOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(overlayOpacity * 100)}
                  disabled={!showOverlay}
                  onChange={(e) => setOverlayOpacity(Number(e.target.value) / 100)}
                  aria-label="Segmentation overlay opacity"
                  className="w-full accent-[#63AEAB] disabled:opacity-35 cursor-pointer"
                />
              </div>
            </div>
          )}

          {hasVisualPreviews && (
            <section className="space-y-3" aria-label="MRI slice thumbnail gallery">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-semibold text-[#FDFBFA]">All MRI Slices</h3>
                <span className="text-[11px] font-mono text-[#9FB2C6]">
                  {slices.length} slices
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {slices.map((slice, index) => {
                  const hasOriginal = Boolean(slice.imageUrl || slice.imageMatrix);
                  const hasOverlay = Boolean(slice.overlayUrl || slice.maskMatrix);
                  const selected = sliceIndex === index;

                  return (
                    <button
                      key={`${slice.index}-${index}`}
                      type="button"
                      onClick={() => setSliceIndex(index)}
                      aria-label={`Select MRI slice ${index + 1} of ${slices.length}`}
                      aria-pressed={selected}
                      className={`rounded-xl border p-2 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#F4B6C2] bg-[#16283D]'
                          : 'border-white/10 bg-[#09131E] hover:border-white/30'
                      }`}
                    >
                      <span className="mb-2 block text-[11px] font-mono text-[#FDFBFA]">
                        Slice {index + 1}/{slices.length}
                      </span>
                      <span className="grid grid-cols-2 gap-1.5">
                        <span className="min-w-0">
                          <span className="mb-1 block text-[9px] text-[#9FB2C6]">Original</span>
                          <span className="relative flex aspect-square items-center justify-center overflow-hidden rounded-md bg-[#0D1B2A]">
                            {slice.imageMatrix ? (
                              <canvas
                                ref={(node) => {
                                  const key = `original-${index}`;
                                  if (node) galleryCanvasRefs.current.set(key, node);
                                  else galleryCanvasRefs.current.delete(key);
                                }}
                                className="h-full w-full object-contain"
                                style={{ imageRendering: 'pixelated' }}
                              />
                            ) : slice.imageUrl ? (
                              <img
                                src={slice.imageUrl}
                                alt={`Original MRI, slice ${index + 1}`}
                                className="h-full w-full object-contain"
                              />
                            ) : (
                              <span className="px-1 text-center text-[9px] text-[#9FB2C6]">
                                Original unavailable
                              </span>
                            )}
                          </span>
                        </span>
                        <span className="min-w-0">
                          <span className="mb-1 block text-[9px] text-[#9FB2C6]">Predicted overlay</span>
                          <span className="relative flex aspect-square items-center justify-center overflow-hidden rounded-md bg-[#0D1B2A]">
                            {slice.overlayUrl ? (
                              <>
                                {slice.imageUrl && (
                                  <img
                                    src={slice.imageUrl}
                                    alt=""
                                    className="absolute inset-0 h-full w-full object-contain"
                                  />
                                )}
                                {showOverlay && (
                                  <img
                                    src={slice.overlayUrl}
                                    alt={`Predicted segmentation overlay, slice ${index + 1}`}
                                    style={{ opacity: overlayOpacity }}
                                    className="absolute inset-0 h-full w-full object-contain"
                                  />
                                )}
                                {!showOverlay && !slice.imageUrl && (
                                  <span className="px-1 text-center text-[9px] text-[#9FB2C6]">
                                    Overlay hidden
                                  </span>
                                )}
                              </>
                            ) : slice.maskMatrix && (slice.imageMatrix || showOverlay) ? (
                              <canvas
                                ref={(node) => {
                                  const key = `overlay-${index}`;
                                  if (node) galleryCanvasRefs.current.set(key, node);
                                  else galleryCanvasRefs.current.delete(key);
                                }}
                                className="h-full w-full object-contain"
                                style={{ imageRendering: 'pixelated' }}
                              />
                            ) : slice.maskMatrix ? (
                              <span className="px-1 text-center text-[9px] text-[#9FB2C6]">
                                Overlay hidden
                              </span>
                            ) : (
                              <span className="px-1 text-center text-[9px] text-[#9FB2C6]">
                                Overlay unavailable
                              </span>
                            )}
                            {hasOriginal && !hasOverlay && (
                              <span className="sr-only">Segmentation overlay unavailable</span>
                            )}
                          </span>
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Honest API Segmentation Summary — only fields genuinely returned by the backend */}
          {mriResult && (
            <div className="pt-5 border-t border-white/10 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-[#FDFBFA]">API Segmentation Summary</h3>
                <button
                  type="button"
                  onClick={() => onNavigate('combined')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-[#0D1B2A] bg-[#FCEBEF] hover:bg-white transition-colors cursor-pointer"
                >
                  <span>Open in Combined Report</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {mriResult.volumeShape && (
                  <div className="rounded-2xl bg-[#16283D] border border-white/10 p-4">
                    <span className="text-[11px] text-[#9FB2C6] block">Volume Dimensions</span>
                    <span className="font-mono text-sm font-semibold text-[#FDFBFA] mt-1 block">
                      {mriResult.volumeShape}
                    </span>
                  </div>
                )}

                {mriResult.numSlices !== null && (
                  <div className="rounded-2xl bg-[#16283D] border border-white/10 p-4">
                    <span className="text-[11px] text-[#9FB2C6] block">Slice Count</span>
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#FDFBFA] mt-1 block">
                      {mriResult.numSlices}
                    </span>
                  </div>
                )}

                {mriResult.meanMaxSoftmaxConfidence !== null && (
                  <div className="rounded-2xl bg-[#16283D] border border-white/10 p-4">
                    <span className="text-[11px] text-[#9FB2C6] block">
                      Mean Max Softmax Confidence
                    </span>
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#FCEBEF] mt-1 block">
                      {(mriResult.meanMaxSoftmaxConfidence * 100).toFixed(2)}%
                    </span>
                  </div>
                )}

                {mriResult.metrics.dice !== undefined && (
                  <div className="rounded-2xl bg-[#16283D] border border-white/10 p-4">
                    <span className="text-[11px] text-[#9FB2C6] block">Mean Dice</span>
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#FCEBEF] mt-1 block">
                      {mriResult.metrics.dice.toFixed(3)}
                    </span>
                  </div>
                )}

                {mriResult.metrics.iou !== undefined && (
                  <div className="rounded-2xl bg-[#16283D] border border-white/10 p-4">
                    <span className="text-[11px] text-[#9FB2C6] block">Mean IoU</span>
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#87C4C1] mt-1 block">
                      {mriResult.metrics.iou.toFixed(3)}
                    </span>
                  </div>
                )}
              </div>

              {mriResult.predictedClasses.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-medium text-[#AFC0D2]">
                    Predicted Segmentation Classes
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {mriResult.predictedClasses.map((cls) => {
                      const style = CLASS_STYLE_BY_ID[cls.id];
                      return (
                        <div
                          key={cls.id}
                          className="rounded-xl bg-[#09131E] border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-3 h-3 rounded-sm shrink-0 border"
                              style={{
                                backgroundColor: style?.color ?? '#3D5673',
                                borderColor: style?.border ?? '#8FA5BC',
                              }}
                              aria-hidden="true"
                            />
                            <span className="text-[#FDFBFA] font-medium truncate">
                              {cls.id}: {cls.name}
                            </span>
                          </div>
                          {(cls.voxelCount !== undefined || cls.percentage !== undefined) && (
                            <span className="font-mono text-[11px] text-[#9FB2C6] tabular-nums shrink-0">
                              {cls.voxelCount !== undefined ? cls.voxelCount.toLocaleString() : ''}
                              {cls.voxelCount !== undefined && cls.percentage !== undefined ? ' · ' : ''}
                              {cls.percentage !== undefined ? `${cls.percentage.toFixed(1)}%` : ''}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {mriResult.modelMetadata.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-medium text-[#AFC0D2]">Available Model Metadata</p>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {mriResult.modelMetadata.map((entry) => (
                      <div
                        key={entry.key}
                        className="rounded-xl bg-[#09131E] border border-white/10 px-3.5 py-2.5 flex items-baseline justify-between gap-3"
                      >
                        <dt className="font-mono text-[#9FB2C6] shrink-0">{entry.key}</dt>
                        <dd className="font-mono text-[#FDFBFA] text-right break-all">{entry.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {!mriResult.volumeShape &&
                mriResult.numSlices === null &&
                mriResult.meanMaxSoftmaxConfidence === null &&
                mriResult.predictedClasses.length === 0 &&
                mriResult.metrics.dice === undefined &&
                mriResult.metrics.iou === undefined &&
                mriResult.modelMetadata.length === 0 && (
                  <p className="text-xs text-[#9FB2C6]">
                    No additional summary fields were returned in the API response.
                  </p>
                )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
