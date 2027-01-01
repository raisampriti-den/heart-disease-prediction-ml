import { useState } from 'react';
import {
  Activity,
  AlertCircle,
  Download,
  FileText,
  Layers,
  Printer,
  ShieldAlert,
} from 'lucide-react';
import { BackendStatusBanner } from '../components/BackendStatusBanner';
import { BeatingHeartIcon } from '../components/BeatingHeartIcon';
import { CardioApiError, generateCombinedReport } from '../services/cardioApi';
import type {
  ClinicalPredictionResult,
  HealthResponse,
  MriSegmentationResult,
} from '../utils/apiParsers';
import type { ClinicalNumericPayload } from '../utils/clinicalSchema';
import type { PageId } from '../components/Navbar';

interface CombinedReportPageProps {
  health: HealthResponse | null;
  checkingHealth: boolean;
  healthError: string | null;
  onRefreshHealth: () => void;
  clinicalPayload: ClinicalNumericPayload | null;
  clinicalResult: ClinicalPredictionResult | null;
  mriFile: File | null;
  mriResult: MriSegmentationResult | null;
  onCombinedUpdate: (
    clinical: ClinicalPredictionResult | null,
    mri: MriSegmentationResult | null,
  ) => void;
  onNavigate: (page: PageId) => void;
}

export function CombinedReportPage({
  health,
  checkingHealth,
  healthError,
  onRefreshHealth,
  clinicalPayload,
  clinicalResult,
  mriFile,
  mriResult,
  onCombinedUpdate,
  onNavigate,
}: CombinedReportPageProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [backendNote, setBackendNote] = useState<string | null>(null);

  const canCallEndpoint = Boolean(clinicalPayload || mriFile);

  const handleRequestCombined = async () => {
    if (!canCallEndpoint) {
      setError('Complete Clinical Analysis or upload an MRI volume first to call POST /api/combined/report.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const report = await generateCombinedReport({
        clinical: clinicalPayload ?? undefined,
        mriFile: mriFile ?? undefined,
      });
      onCombinedUpdate(report.clinical ?? clinicalResult, report.mri ?? mriResult);
      if (report.note) setBackendNote(report.note);
    } catch (err) {
      setError(
        err instanceof CardioApiError
          ? err.message
          : 'Failed to communicate with POST /api/combined/report.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      disclaimer:
        'Independent model outputs for research viewing only. Not combined into a unified clinical diagnosis.',
      clinicalLogisticRegression: clinicalResult ? clinicalResult.raw : null,
      mriAcdcUNet: mriResult ? mriResult.raw : null,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cardiovision-report.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const prob1 = clinicalResult?.class1Probability ?? null;

  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 py-10 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#0D1B2A]">
            <FileText className="w-4 h-4 text-[#EE6F68]" aria-hidden="true" />
            <span>Side-by-Side Research Report</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-medium text-[#0D1B2A] tracking-tight">
            Combined Report
          </h1>
          <p className="text-sm sm:text-base text-[#4C6278] leading-relaxed">
            Review outputs from the Clinical Logistic Regression model and the ACDC Cardiac MRI
            Segmentation model in separate, clearly labeled sections.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 no-print shrink-0">
          <button
            type="button"
            onClick={handleExportJson}
            disabled={!clinicalResult && !mriResult}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium text-[#0D1B2A] bg-white border border-[#DED3C8] hover:border-[#0D1B2A]/40 disabled:opacity-45 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium text-[#0D1B2A] bg-white border border-[#DED3C8] hover:border-[#0D1B2A]/40 transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            Print Report
          </button>
        </div>
      </div>

      {/* Explicit non-fusion notice */}
      <div className="rounded-2xl bg-[#FCEBEF]/70 border border-[#F4CED4] px-5 py-4 flex items-start gap-3.5">
        <ShieldAlert className="w-5 h-5 text-[#C83E37] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[#0D1B2A]">
            Independent Outputs — Never Merged Into a Single Diagnosis
          </p>
          <p className="text-xs text-[#4C3A40] leading-relaxed">
            Tabular clinical probability and cardiac MRI segmentation evaluate fundamentally
            different modalities. CardioVision strictly presents each model&apos;s raw output
            separately and never calculates a composite risk score or clinical diagnosis.
          </p>
        </div>
      </div>

      <div className="no-print">
        <BackendStatusBanner
          health={health}
          checking={checkingHealth}
          error={healthError}
          onRefresh={onRefreshHealth}
          compact
        />
      </div>

      {/* Direct endpoint runner */}
      <div className="rounded-2xl bg-[#F5EFE9] border border-[#E5DBD1] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-[#0D1B2A]">
            Run via Combined Endpoint
          </p>
          <p className="text-xs text-[#5E7388]">
            Send your current clinical inputs and/or MRI volume directly to{' '}
            <span className="font-mono text-[#0D1B2A] whitespace-nowrap">POST /api/combined/report</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRequestCombined}
          disabled={!canCallEndpoint || submitting}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold text-white bg-[#0D1B2A] hover:bg-[#16283D] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {submitting && <BeatingHeartIcon size={15} tone="coral" />}
          <span>{submitting ? 'Generating Report…' : 'Fetch Combined Report'}</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FFF4F4] border border-[#F2C3CA] p-4 flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-[#D9524C] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs text-[#5E3A3E] leading-relaxed">{error}</p>
        </div>
      )}

      {/* Two strictly separate output cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Panel A: Clinical Logistic Regression Output */}
        <section className="rounded-3xl bg-white border border-[#E8DFD6] p-7 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-[#F2EBE4] pb-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D9524C]">
                  <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Model 01 · Tabular Clinical</span>
                </div>
                <h2 className="text-2xl font-display font-medium text-[#0D1B2A]">
                  Logistic Regression Output
                </h2>
              </div>
              <BeatingHeartIcon size={20} tone="coral" animated={Boolean(clinicalResult)} />
            </div>

            {clinicalResult ? (
              <div className="space-y-5">
                <div className="rounded-2xl bg-[#FAF7F4] p-5 border border-[#ECE4DC]">
                  <p className="text-xs text-[#5E7388]">Predicted Class</p>
                  <p className="text-2xl font-display font-medium text-[#0D1B2A] mt-1">
                    {clinicalResult.label ?? `Class ${clinicalResult.prediction}`}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-medium text-[#4C6278]">Class-1 Probability</span>
                    <span className="text-2xl font-mono font-semibold tabular-nums text-[#0D1B2A]">
                      {prob1 !== null ? `${(prob1 * 100).toFixed(1)}%` : '—'}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#F2EBE4] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#EE6F68]"
                      style={{ width: prob1 !== null ? `${prob1 * 100}%` : '0%' }}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#FAF7F4] border border-dashed border-[#DDD3C8] p-8 text-center space-y-3">
                <p className="text-sm font-medium text-[#0D1B2A]">No clinical output recorded</p>
                <p className="text-xs text-[#5E7388]">
                  Run the 13-feature Cleveland clinical model to populate this independent panel.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('clinical')}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-white bg-[#0D1B2A] hover:bg-[#16283D] transition-colors cursor-pointer no-print"
                >
                  Go to Clinical Analysis
                </button>
              </div>
            )}
          </div>

          <p className="text-[11px] text-[#7A6B63] pt-3 border-t border-[#F2EBE4]">
            Evaluates tabular patient features only. Reported independently from MRI imaging.
          </p>
        </section>

        {/* Panel B: ACDC U-Net MRI Output */}
        <section className="rounded-3xl bg-white border border-[#E8DFD6] p-7 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-[#F2EBE4] pb-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#397D7A]">
                  <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Model 02 · Cardiac Imaging</span>
                </div>
                <h2 className="text-2xl font-display font-medium text-[#0D1B2A]">
                  ACDC Cardiac MRI Segmentation
                </h2>
              </div>
              <BeatingHeartIcon size={20} tone="teal" animated={Boolean(mriResult)} />
            </div>

            {mriResult ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {(mriResult.filename || mriFile?.name) && (
                    <div className="rounded-2xl bg-[#FAF7F4] p-4 border border-[#ECE4DC]">
                      <p className="text-xs text-[#5E7388]">Volume File</p>
                      <p className="text-xs font-mono font-medium text-[#0D1B2A] mt-1.5 truncate">
                        {mriResult.filename ?? mriFile?.name}
                      </p>
                    </div>
                  )}

                  {mriResult.volumeShape && (
                    <div className="rounded-2xl bg-[#FAF7F4] p-4 border border-[#ECE4DC]">
                      <p className="text-xs text-[#5E7388]">Volume Dimensions</p>
                      <p className="text-sm font-mono font-semibold text-[#0D1B2A] mt-1">
                        {mriResult.volumeShape}
                      </p>
                    </div>
                  )}

                  {mriResult.numSlices !== null && (
                    <div className="rounded-2xl bg-[#FAF7F4] p-4 border border-[#ECE4DC]">
                      <p className="text-xs text-[#5E7388]">Slice Count</p>
                      <p className="text-xl font-mono font-semibold tabular-nums text-[#0D1B2A] mt-1">
                        {mriResult.numSlices}
                      </p>
                    </div>
                  )}

                  {mriResult.meanMaxSoftmaxConfidence !== null && (
                    <div className="rounded-2xl bg-[#FAF7F4] p-4 border border-[#ECE4DC]">
                      <p className="text-xs text-[#5E7388]">Mean Max Softmax Confidence</p>
                      <p className="text-xl font-mono font-semibold tabular-nums text-[#0D1B2A] mt-1">
                        {(mriResult.meanMaxSoftmaxConfidence * 100).toFixed(2)}%
                      </p>
                    </div>
                  )}
                </div>

                {(mriResult.metrics.dice !== undefined || mriResult.metrics.iou !== undefined) && (
                  <div className="grid grid-cols-2 gap-3.5 text-xs">
                    {mriResult.metrics.dice !== undefined && (
                      <div className="rounded-xl bg-[#F0F8F7] p-3.5 border border-[#C6E1DE]">
                        <span className="text-[#4C6278] block">Mean Dice</span>
                        <span className="font-mono text-lg font-semibold tabular-nums text-[#0D1B2A]">
                          {mriResult.metrics.dice.toFixed(3)}
                        </span>
                      </div>
                    )}
                    {mriResult.metrics.iou !== undefined && (
                      <div className="rounded-xl bg-[#F0F8F7] p-3.5 border border-[#C6E1DE]">
                        <span className="text-[#4C6278] block">Mean IoU</span>
                        <span className="font-mono text-lg font-semibold tabular-nums text-[#0D1B2A]">
                          {mriResult.metrics.iou.toFixed(3)}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {mriResult.predictedClasses.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#4C6278]">
                      Predicted Segmentation Classes
                    </p>
                    <ul className="space-y-1.5 text-xs">
                      {mriResult.predictedClasses.map((cls) => (
                        <li
                          key={cls.id}
                          className="rounded-xl bg-[#FAF7F4] border border-[#ECE4DC] px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <span className="font-medium text-[#0D1B2A]">
                            {cls.id}: {cls.name}
                          </span>
                          {(cls.voxelCount !== undefined || cls.percentage !== undefined) && (
                            <span className="font-mono text-[11px] text-[#5E7388] tabular-nums">
                              {cls.voxelCount !== undefined ? cls.voxelCount.toLocaleString() : ''}
                              {cls.voxelCount !== undefined && cls.percentage !== undefined ? ' · ' : ''}
                              {cls.percentage !== undefined ? `${cls.percentage.toFixed(1)}%` : ''}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {mriResult.modelMetadata.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#4C6278]">Available Model Metadata</p>
                    <dl className="space-y-1.5 text-xs">
                      {mriResult.modelMetadata.map((entry) => (
                        <div
                          key={entry.key}
                          className="flex items-baseline justify-between gap-3 border-b border-[#F2EBE4] pb-1 last:border-b-0"
                        >
                          <dt className="font-mono text-[#5E7388]">{entry.key}</dt>
                          <dd className="font-mono text-[#0D1B2A] text-right break-all">{entry.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}

                {!mriResult.hasVisualPreviews && (
                  <p className="text-[11px] text-[#5E7388] rounded-xl bg-[#FAF7F4] border border-[#ECE4DC] px-3.5 py-2.5 leading-relaxed">
                    Visual previews and mask arrays were not supplied by the backend; only returned
                    summary values are displayed above.
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-[#FAF7F4] border border-dashed border-[#DDD3C8] p-8 text-center space-y-3">
                <p className="text-sm font-medium text-[#0D1B2A]">No MRI output recorded</p>
                <p className="text-xs text-[#5E7388]">
                  Upload a <span className="font-mono text-[#0D1B2A]">.h5</span> or{' '}
                  <span className="font-mono text-[#0D1B2A]">.hdf5</span> file containing a 3D{' '}
                  <span className="font-mono text-[#0D1B2A]">image</span> dataset in MRI Analysis to
                  populate this independent panel.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('mri')}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-white bg-[#397D7A] hover:bg-[#2E6664] transition-colors cursor-pointer no-print"
                >
                  Go to MRI Analysis
                </button>
              </div>
            )}
          </div>

          <p className="text-[11px] text-[#7A6B63] pt-3 border-t border-[#F2EBE4]">
            Segments Background, Right ventricle cavity, Myocardium, and Left ventricle cavity
            classes only. Anatomical segmentation only — not disease detection. Reported
            independently from clinical features.
          </p>
        </section>
      </div>

      {backendNote && (
        <div className="rounded-2xl bg-[#F5EFE9] border border-[#E5DBD1] p-4 text-xs text-[#3D5673]">
          <span className="font-semibold text-[#0D1B2A]">Backend note: </span>
          {backendNote}
        </div>
      )}
    </div>
  );
}
