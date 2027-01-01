import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Code2,
  FileEdit,
  RotateCcw,
} from 'lucide-react';
import { BackendStatusBanner } from '../components/BackendStatusBanner';
import { BeatingHeartIcon } from '../components/BeatingHeartIcon';
import { predictClinical, CardioApiError } from '../services/cardioApi';
import {
  buildClinicalPayload,
  CLINICAL_FEATURE_ORDER,
  CLINICAL_FIELDS,
  describeClinicalValue,
  EMPTY_CLINICAL_FORM,
  REFERENCE_CLINICAL_INPUTS,
  validateClinicalForm,
  type ClinicalFormValues,
  type ClinicalNumericPayload,
} from '../utils/clinicalSchema';
import type { ClinicalPredictionResult, HealthResponse } from '../utils/apiParsers';
import type { PageId } from '../components/Navbar';

interface ClinicalAnalysisPageProps {
  health: HealthResponse | null;
  checkingHealth: boolean;
  healthError: string | null;
  onRefreshHealth: () => void;
  clinicalValues: ClinicalFormValues;
  onClinicalValuesChange: (next: ClinicalFormValues) => void;
  clinicalResult: ClinicalPredictionResult | null;
  onClinicalResultChange: (res: ClinicalPredictionResult | null, payload: ClinicalNumericPayload | null) => void;
  onNavigate: (page: PageId) => void;
}

const GROUPS = [
  'Demographics & Vitals',
  'Symptoms & ECG',
  'Stress Test & Imaging',
] as const;

export function ClinicalAnalysisPage({
  health,
  checkingHealth,
  healthError,
  onRefreshHealth,
  clinicalValues,
  onClinicalValuesChange,
  clinicalResult,
  onClinicalResultChange,
  onNavigate,
}: ClinicalAnalysisPageProps) {
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof ClinicalFormValues, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [showPayload, setShowPayload] = useState(false);

  const filledCount = useMemo(
    () => CLINICAL_FIELDS.filter((f) => clinicalValues[f.key].trim() !== '').length,
    [clinicalValues],
  );

  const previewPayload = useMemo(() => {
    const out: Record<string, number | string> = {};
    for (const key of CLINICAL_FEATURE_ORDER) {
      const raw = clinicalValues[key].trim();
      out[key] = raw ? Number(raw) : '—';
    }
    return out;
  }, [clinicalValues]);

  const handleFieldChange = (key: keyof ClinicalFormValues, value: string) => {
    onClinicalValuesChange({ ...clinicalValues, [key]: value });
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const handleFillReference = () => {
    onClinicalValuesChange({ ...REFERENCE_CLINICAL_INPUTS });
    setFieldErrors({});
    setApiError(null);
  };

  const handleClear = () => {
    onClinicalValuesChange({ ...EMPTY_CLINICAL_FORM });
    onClinicalResultChange(null, null);
    setFieldErrors({});
    setApiError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);

    const errors = validateClinicalForm(clinicalValues);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    const payload = buildClinicalPayload(clinicalValues);
    setSubmitting(true);
    try {
      const result = await predictClinical(payload);
      onClinicalResultChange(result, payload);
    } catch (err) {
      const msg =
        err instanceof CardioApiError
          ? err.message
          : 'Failed to communicate with POST /api/clinical/predict.';
      setApiError(msg);
      onClinicalResultChange(null, payload);
    } finally {
      setSubmitting(false);
    }
  };

  const prob1 = clinicalResult?.class1Probability ?? null;
  const prob1Percent = prob1 !== null ? Math.round(prob1 * 1000) / 10 : null;
  const isPositiveClass =
    clinicalResult !== null &&
    (clinicalResult.prediction === 1 ||
      clinicalResult.prediction === '1' ||
      String(clinicalResult.prediction).toLowerCase().includes('positive') ||
      String(clinicalResult.prediction).toLowerCase().includes('disease'));

  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#D9524C]">
            <BeatingHeartIcon size={16} tone="coral" />
            <span>Cleveland Heart Disease · Logistic Regression</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-medium text-[#0D1B2A] tracking-tight">
            Clinical Analysis
          </h1>
          <p className="text-sm sm:text-base text-[#4C6278] leading-relaxed">
            Enter all 13 clinical features with readable labels where verified mappings exist and
            numerical values for <span className="font-mono text-xs text-[#0D1B2A]">ca</span> and{' '}
            <span className="font-mono text-xs text-[#0D1B2A]">thal</span>. CardioVision sends the
            exact ordered numeric payload to{' '}
            <span className="font-mono text-xs text-[#0D1B2A] whitespace-nowrap">POST /api/clinical/predict</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleFillReference}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium text-[#0D1B2A] bg-white border border-[#DED3C8] hover:border-[#EE6F68]/60 transition-colors cursor-pointer"
          >
            <FileEdit className="w-3.5 h-3.5 text-[#EE6F68]" aria-hidden="true" />
            Fill Sample Inputs
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium text-[#4C6278] hover:text-[#0D1B2A] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Clear Form
          </button>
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
        {/* Left: 13-feature human-readable form */}
        <form onSubmit={handleSubmit} noValidate className="lg:col-span-8 space-y-6">
          {GROUPS.map((groupName) => {
            const fields = CLINICAL_FIELDS.filter((f) => f.group === groupName);
            return (
              <section
                key={groupName}
                className="rounded-3xl bg-white border border-[#E8DFD6] p-6 sm:p-7 space-y-5"
              >
                <div className="flex items-center justify-between border-b border-[#F2EBE4] pb-3">
                  <h2 className="text-lg font-display font-medium text-[#0D1B2A]">{groupName}</h2>
                  <span className="text-xs font-mono text-[#7A6B63]">
                    {fields.length} features
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {fields.map((field) => {
                    const err = fieldErrors[field.key];
                    const id = `clinical-${field.key}`;
                    return (
                      <div
                        key={field.key}
                        className={
                          field.key === 'restecg' || field.key === 'thal' || field.key === 'fbs'
                            ? 'sm:col-span-2'
                            : ''
                        }
                      >
                        <label
                          htmlFor={id}
                          className="flex items-baseline justify-between gap-2 text-sm font-medium text-[#0D1B2A] mb-1.5"
                        >
                          <span>{field.label}</span>
                          {field.unit && (
                            <span className="text-xs font-normal text-[#7A6B63]">{field.unit}</span>
                          )}
                        </label>

                        {field.kind === 'select' && field.options ? (
                          <select
                            id={id}
                            value={clinicalValues[field.key]}
                            onChange={(e) => handleFieldChange(field.key, e.target.value)}
                            aria-invalid={Boolean(err)}
                            className={`w-full rounded-xl px-3.5 py-2.5 text-sm bg-[#FAF7F4] border text-[#0D1B2A] focus:outline-none focus:ring-2 transition-colors ${
                              err
                                ? 'border-[#D9524C] focus:ring-[#D9524C]/30'
                                : 'border-[#DDD3C8] focus:ring-[#4D9E9B]/40 focus:border-[#4D9E9B]'
                            }`}
                          >
                            <option value="">Select an option…</option>
                            {field.options.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            id={id}
                            type="number"
                            inputMode="decimal"
                            min={field.min}
                            max={field.max}
                            step={field.step}
                            placeholder={field.placeholder}
                            value={clinicalValues[field.key]}
                            onChange={(e) => handleFieldChange(field.key, e.target.value)}
                            aria-invalid={Boolean(err)}
                            className={`w-full rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#FAF7F4] border text-[#0D1B2A] placeholder:font-sans placeholder:text-[#9AA5B1] focus:outline-none focus:ring-2 transition-colors ${
                              err
                                ? 'border-[#D9524C] focus:ring-[#D9524C]/30'
                                : 'border-[#DDD3C8] focus:ring-[#4D9E9B]/40 focus:border-[#4D9E9B]'
                            }`}
                          />
                        )}

                        <p className="mt-1.5 text-xs text-[#6B7A8A] leading-snug">
                          {err ? (
                            <span className="text-[#C83E37] font-medium">{err}</span>
                          ) : (
                            field.helper
                          )}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {/* Optional payload preview */}
          <div className="rounded-2xl bg-[#F5EFE9] border border-[#E5DBD1] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowPayload((prev) => !prev)}
              aria-expanded={showPayload}
              className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-semibold text-[#16283D] hover:bg-[#EFE7DF] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Code2 className="w-4 h-4 text-[#397D7A]" aria-hidden="true" />
                Inspect Request Payload
              </span>
              {showPayload ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            {showPayload && (
              <div className="px-5 pb-5 pt-2 space-y-3 border-t border-[#E5DBD1]">
                <p className="text-xs text-[#4C6278] leading-relaxed">
                  Exact 13-feature order sent to FastAPI:{' '}
                  <span className="font-mono text-[11px] text-[#0D1B2A]">
                    {CLINICAL_FEATURE_ORDER.join(', ')}
                  </span>
                </p>
                <pre className="p-4 rounded-xl bg-[#0D1B2A] text-[#FCEBEF] text-xs font-mono overflow-x-auto leading-relaxed">
                  {JSON.stringify(previewPayload, null, 2)}
                </pre>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
            <p className="text-xs text-[#5E7388] font-mono tabular-nums">
              {filledCount} / 13 clinical features entered
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full text-sm font-semibold text-white bg-[#0D1B2A] hover:bg-[#16283D] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? (
                <>
                  <BeatingHeartIcon size={18} tone="coral" />
                  <span>Running Logistic Regression…</span>
                </>
              ) : (
                <>
                  <span>Run Clinical Prediction</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </form>

        {/* Right: Prediction output panel (strictly honest, zero fabricated outputs) */}
        <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
          <div className="rounded-3xl bg-white border border-[#E8DFD6] p-6 sm:p-7 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-display font-medium text-[#0D1B2A]">
                Prediction Output
              </h2>
              <BeatingHeartIcon size={20} tone={clinicalResult ? (isPositiveClass ? 'coral' : 'teal') : 'navy'} animated={submitting || Boolean(clinicalResult)} />
            </div>

            {apiError && (
              <div
                role="alert"
                className="rounded-2xl bg-[#FFF4F4] border border-[#F2C3CA] p-4 flex items-start gap-3"
              >
                <AlertCircle className="w-5 h-5 text-[#D9524C] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#9E2A25]">Prediction Request Failed</p>
                  <p className="text-xs text-[#5E3A3E] leading-relaxed">{apiError}</p>
                </div>
              </div>
            )}

            {!clinicalResult && !submitting && !apiError && (
              <div className="rounded-2xl bg-[#FAF7F4] border border-dashed border-[#DDD3C8] p-6 text-center space-y-3">
                <div className="mx-auto w-12 h-12 rounded-2xl bg-[#FCEBEF] flex items-center justify-center">
                  <BeatingHeartIcon size={26} tone="coral" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-[#0D1B2A]">Awaiting live prediction</p>
                  <p className="text-xs text-[#5E7388] leading-relaxed">
                    Submit all 13 clinical features to request a prediction and class-1 probability
                    from your FastAPI Logistic Regression model.
                  </p>
                </div>
              </div>
            )}

            {submitting && (
              <div className="rounded-2xl bg-[#FAF7F4] p-8 text-center space-y-3">
                <div className="mx-auto w-14 h-14 rounded-full bg-[#FCEBEF] flex items-center justify-center">
                  <BeatingHeartIcon size={30} tone="coral" />
                </div>
                <p className="text-sm font-medium text-[#0D1B2A]">Waiting for model response…</p>
              </div>
            )}

            {clinicalResult && !submitting && (
              <div className="space-y-5">
                <div
                  className={`rounded-2xl p-5 border ${
                    isPositiveClass
                      ? 'bg-[#FFF5F5] border-[#F4C7CD]'
                      : 'bg-[#F0F8F7] border-[#BBDCD9]'
                  }`}
                >
                  <p className="text-xs font-medium text-[#5E7388]">Predicted Class</p>
                  <p className="mt-1 text-2xl font-display font-medium text-[#0D1B2A]">
                    {clinicalResult.label ?? `Class ${clinicalResult.prediction}`}
                  </p>
                  <p className="mt-1 text-xs font-mono text-[#4C6278]">
                    Raw class output: {String(clinicalResult.prediction)}
                  </p>
                </div>

                {/* Class-1 probability gauge */}
                <div className="space-y-2.5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-medium text-[#4C6278]">Class-1 Probability</span>
                    <span className="text-2xl font-mono font-semibold tabular-nums text-[#0D1B2A]">
                      {prob1Percent !== null ? `${prob1Percent.toFixed(1)}%` : '—'}
                    </span>
                  </div>
                  <div className="h-3 w-full rounded-full bg-[#F2EBE4] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: prob1Percent !== null ? `${prob1Percent}%` : '0%',
                        background:
                          prob1Percent !== null && prob1Percent >= 50
                            ? 'linear-gradient(90deg, #F4B6C2 0%, #EE6F68 100%)'
                            : 'linear-gradient(90deg, #87C4C1 0%, #397D7A 100%)',
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-mono text-[#7A6B63]">
                    <span>0.000</span>
                    <span>
                      {clinicalResult.threshold !== undefined
                        ? `Threshold ${clinicalResult.threshold.toFixed(2)}`
                        : '0.500'}
                    </span>
                    <span>1.000</span>
                  </div>
                </div>

                {clinicalResult.class0Probability !== null && (
                  <div className="flex items-center justify-between text-xs pt-3 border-t border-[#F2EBE4]">
                    <span className="text-[#5E7388]">Class-0 Probability</span>
                    <span className="font-mono font-medium tabular-nums text-[#0D1B2A]">
                      {(clinicalResult.class0Probability * 100).toFixed(1)}%
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onNavigate('combined')}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold text-[#0D1B2A] bg-[#FCEBEF] hover:bg-[#F7D6DC] transition-colors cursor-pointer"
                >
                  <span>Open in Combined Report</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            <div className="pt-4 border-t border-[#F2EBE4] space-y-2">
              <p className="text-xs font-semibold text-[#0D1B2A]">Current Input Summary</p>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                {[
                  { key: 'age' as const, label: 'Age' },
                  { key: 'sex' as const, label: 'Sex' },
                  { key: 'cp' as const, label: 'Chest Pain' },
                  { key: 'trestbps' as const, label: 'Resting BP' },
                  { key: 'chol' as const, label: 'Cholesterol' },
                  { key: 'thalach' as const, label: 'Max HR' },
                  { key: 'ca' as const, label: 'ca' },
                  { key: 'thal' as const, label: 'thal' },
                ].map((item) => (
                  <div key={item.key} className="truncate">
                    <dt className="text-[#7A6B63] inline">{item.label}: </dt>
                    <dd className="text-[#0D1B2A] font-medium inline">
                      {clinicalValues[item.key]
                        ? describeClinicalValue(item.key, clinicalValues[item.key])
                        : '—'}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          <p className="text-xs text-[#6B7A8A] leading-relaxed px-2">
            Note: Sample inputs only populate the form for quick testing—they are not predictions.
            All model outputs come strictly from your connected FastAPI backend.
          </p>
        </aside>
      </div>
    </div>
  );
}
