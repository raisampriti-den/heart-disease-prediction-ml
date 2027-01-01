/**
 * Defensive, strictly honest response parsers for the existing FastAPI backend.
 * Never fabricates prediction scores, MRI previews, masks, or performance metrics.
 */

export const ACCEPTED_MRI_EXTENSIONS = ['.h5', '.hdf5'] as const;

export const MRI_SEGMENTATION_CLASSES = [
  { id: 0, name: 'Background' },
  { id: 1, name: 'Right ventricle cavity' },
  { id: 2, name: 'Myocardium' },
  { id: 3, name: 'Left ventricle cavity' },
] as const;

export function isValidHdf5FileName(fileName: string): boolean {
  const lower = fileName.trim().toLowerCase();
  return ACCEPTED_MRI_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function getMriClassName(classId: number): string {
  const match = MRI_SEGMENTATION_CLASSES.find((c) => c.id === classId);
  return match ? match.name : `Class ${classId}`;
}

export interface HealthResponse {
  status: string;
  service?: string;
  modelsLoaded?: Record<string, boolean>;
  raw: Record<string, unknown>;
}

export interface ClinicalMetrics {
  accuracy?: number;
  rocAuc?: number;
  precision?: number;
  recall?: number;
  f1?: number;
  confusionMatrix?: number[][];
}

export interface MriMetrics {
  dice?: number;
  iou?: number;
  rvDice?: number;
  myoDice?: number;
  lvDice?: number;
  rvIou?: number;
  myoIou?: number;
  lvIou?: number;
}

export interface ModelsInfoResponse {
  clinicalName?: string;
  clinicalFeatures?: string[];
  mriName?: string;
  mriClasses?: string[];
  clinicalMetrics: ClinicalMetrics;
  mriMetrics: MriMetrics;
  raw: Record<string, unknown>;
}

export interface ClinicalPredictionResult {
  prediction: number | string;
  label?: string;
  class1Probability: number | null;
  class0Probability: number | null;
  threshold?: number;
  modelName?: string;
  raw: Record<string, unknown>;
}

export interface MriSlicePayload {
  index: number;
  imageUrl: string | null;
  overlayUrl: string | null;
  imageMatrix: number[][] | null;
  maskMatrix: number[][] | null;
  pixelCounts?: {
    background?: number;
    rv?: number;
    myo?: number;
    lv?: number;
  };
}

export interface MriPredictedClassSummary {
  id: number;
  name: string;
  voxelCount?: number;
  percentage?: number;
}

export interface MriMetadataEntry {
  key: string;
  value: string;
}

export interface MriSegmentationResult {
  filename?: string;
  volumeShape: string | null;
  numSlices: number | null;
  predictedClasses: MriPredictedClassSummary[];
  meanMaxSoftmaxConfidence: number | null;
  modelMetadata: MriMetadataEntry[];
  hasVisualPreviews: boolean;
  slices: MriSlicePayload[];
  metrics: {
    dice?: number;
    iou?: number;
    rvAreaPercent?: number;
    myoAreaPercent?: number;
    lvAreaPercent?: number;
  };
  raw: Record<string, unknown>;
}

export interface CombinedReportResult {
  clinical: ClinicalPredictionResult | null;
  mri: MriSegmentationResult | null;
  note?: string;
  generatedAt?: string;
  raw: Record<string, unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pickNumber(obj: Record<string, unknown> | undefined, keys: string[]): number | undefined {
  if (!obj) return undefined;
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim() !== '' && Number.isFinite(Number(val))) {
      return Number(val);
    }
  }
  return undefined;
}

function normalizeProbability(value: number | undefined): number | null {
  if (value === undefined || !Number.isFinite(value)) return null;
  if (value > 1 && value <= 100) return value / 100;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

function normalizeImageSrc(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const trimmed = value.trim();
  if (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://')
  ) {
    return trimmed;
  }
  return `data:image/png;base64,${trimmed}`;
}

function isNumberMatrix(value: unknown): value is number[][] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    Array.isArray(value[0]) &&
    value[0].length > 0 &&
    typeof value[0][0] === 'number'
  );
}

function formatVolumeShape(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  if (Array.isArray(value) && value.length > 0 && value.every((v) => typeof v === 'number' && Number.isFinite(v))) {
    return value.join(' × ');
  }
  if (isRecord(value)) {
    const entries = Object.entries(value)
      .filter(([, v]) => typeof v === 'number' && Number.isFinite(v))
      .map(([k, v]) => `${k}: ${v}`);
    return entries.length > 0 ? entries.join(', ') : null;
  }
  return null;
}

function parseClassIdFromKey(key: string): number | null {
  if (/^\d+$/.test(key)) return Number(key);
  const lower = key.toLowerCase();
  if (lower.includes('background') || lower === 'bg') return 0;
  if (lower === 'rv' || lower.includes('right')) return 1;
  if (lower === 'myo' || lower.includes('myocardium')) return 2;
  if (lower === 'lv' || lower.includes('left')) return 3;
  return null;
}

function extractPredictedClasses(data: Record<string, unknown>): MriPredictedClassSummary[] {
  const byId = new Map<number, MriPredictedClassSummary>();

  const ensure = (id: number, name?: string) => {
    const existing = byId.get(id);
    if (existing) {
      if (name && !existing.name) existing.name = name;
      return existing;
    }
    const created: MriPredictedClassSummary = {
      id,
      name: name ?? getMriClassName(id),
    };
    byId.set(id, created);
    return created;
  };

  // Array of class IDs, strings, or summary objects
  const listCandidates = [
    data.predicted_classes,
    data.classes_present,
    data.unique_classes,
    data.class_summary,
    data.segmentation_classes,
    data.predicted_classes_present,
  ];
  for (const candidate of listCandidates) {
    if (!Array.isArray(candidate)) continue;
    candidate.forEach((entry) => {
      if (typeof entry === 'number' && Number.isFinite(entry)) {
        ensure(entry);
      } else if (typeof entry === 'string' && entry.trim()) {
        const parsedId = parseClassIdFromKey(entry.trim());
        if (parsedId !== null) {
          ensure(parsedId);
        }
      } else if (isRecord(entry)) {
        const idRaw = pickNumber(entry, ['id', 'class_id', 'class', 'label_id']);
        const nameRaw =
          typeof entry.name === 'string'
            ? entry.name
            : typeof entry.label === 'string'
              ? entry.label
              : undefined;
        const parsedId =
          idRaw !== undefined ? idRaw : nameRaw ? parseClassIdFromKey(nameRaw) : null;
        if (parsedId !== null) {
          const item = ensure(parsedId, nameRaw);
          const count = pickNumber(entry, ['count', 'voxel_count', 'pixel_count', 'voxels', 'pixels']);
          const pct = pickNumber(entry, ['percentage', 'percent', 'ratio', 'fraction']);
          if (count !== undefined) item.voxelCount = count;
          if (pct !== undefined) {
            item.percentage = pct > 1 && pct <= 100 ? pct : pct * 100;
          }
        }
      }
    });
  }

  // Dictionary of counts (e.g. class_counts / voxel_counts / segmentation_summary)
  const countMaps = [
    data.class_counts,
    data.voxel_counts,
    data.pixel_counts,
    data.segmentation_summary,
    data.class_distribution,
  ];
  for (const map of countMaps) {
    if (!isRecord(map)) continue;
    for (const [k, v] of Object.entries(map)) {
      const id = parseClassIdFromKey(k);
      if (id === null) continue;
      if (typeof v === 'number' && Number.isFinite(v)) {
        const item = ensure(id);
        item.voxelCount = v;
      } else if (isRecord(v)) {
        const item = ensure(id, typeof v.name === 'string' ? v.name : undefined);
        const count = pickNumber(v, ['count', 'voxel_count', 'pixel_count', 'voxels', 'pixels']);
        const pct = pickNumber(v, ['percentage', 'percent', 'ratio', 'fraction']);
        if (count !== undefined) item.voxelCount = count;
        if (pct !== undefined) {
          item.percentage = pct > 1 && pct <= 100 ? pct : pct * 100;
        }
      }
    }
  }

  return Array.from(byId.values()).sort((a, b) => a.id - b.id);
}

function formatMetaValue(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value.trim() || null;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    const simple = value.filter((x) => typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean');
    return simple.length > 0 ? simple.join(', ') : null;
  }
  return null;
}

function extractModelMetadata(data: Record<string, unknown>): MriMetadataEntry[] {
  const entries: MriMetadataEntry[] = [];
  const seen = new Set<string>();

  const pushEntry = (key: string, value: unknown) => {
    const formatted = formatMetaValue(value);
    if (!formatted || seen.has(key)) return;
    seen.add(key);
    entries.push({ key, value: formatted });
  };

  const topKeys = ['model', 'model_name', 'architecture', 'version', 'device', 'checkpoint', 'checkpoint_used', 'num_classes', 'dataset'];
  for (const key of topKeys) {
    if (key in data) pushEntry(key, data[key]);
  }

  const metaBlocks = [data.model_metadata, data.model_info, data.metadata];
  for (const block of metaBlocks) {
    if (!isRecord(block)) continue;
    for (const [k, v] of Object.entries(block)) {
      pushEntry(k, v);
    }
  }

  return entries;
}

export function parseHealthResponse(data: unknown): HealthResponse {
  if (!isRecord(data)) {
    throw new Error('Unexpected response format from GET /health.');
  }
  const status = typeof data.status === 'string' ? data.status : 'ok';
  const service = typeof data.service === 'string' ? data.service : undefined;
  const availabilityLoaded =
    typeof data.clinical_model_available === 'boolean' ||
    typeof data.mri_model_available === 'boolean'
      ? {
          clinical: Boolean(data.clinical_model_available),
          mri: Boolean(data.mri_model_available),
        }
      : undefined;

  const modelsLoaded = isRecord(data.models_loaded)
    ? Object.fromEntries(
        Object.entries(data.models_loaded).map(([k, v]) => [k, Boolean(v)]),
      )
    : availabilityLoaded;
  return { status, service, modelsLoaded, raw: data };
}

export function parseModelsInfoResponse(data: unknown): ModelsInfoResponse {
  if (!isRecord(data)) {
    throw new Error('Unexpected response format from GET /api/models/info.');
  }

  const clinicalBlock = isRecord(data.clinical)
    ? data.clinical
    : isRecord(data.clinical_model)
      ? data.clinical_model
      : isRecord(data.logistic_regression)
        ? data.logistic_regression
        : undefined;

  const clinicalMetricsSrc =
    (clinicalBlock && isRecord(clinicalBlock.metrics) ? clinicalBlock.metrics : undefined) ??
    clinicalBlock ??
    (isRecord(data.clinical_metrics) ? data.clinical_metrics : undefined) ??
    data;

  const mriBlock = isRecord(data.mri)
    ? data.mri
    : isRecord(data.mri_model)
      ? data.mri_model
      : isRecord(data.unet)
        ? data.unet
        : undefined;

  const mriMetricsSrc =
    (mriBlock && isRecord(mriBlock.metrics) ? mriBlock.metrics : undefined) ??
    mriBlock ??
    (isRecord(data.mri_metrics) ? data.mri_metrics : undefined) ??
    data;

  const perClassDice =
    (isRecord(mriMetricsSrc.per_class_dice) ? mriMetricsSrc.per_class_dice : undefined) ??
    (isRecord(mriMetricsSrc.dice_per_class) ? mriMetricsSrc.dice_per_class : undefined);

  const perClassIou =
    (isRecord(mriMetricsSrc.per_class_iou) ? mriMetricsSrc.per_class_iou : undefined) ??
    (isRecord(mriMetricsSrc.iou_per_class) ? mriMetricsSrc.iou_per_class : undefined);

  const confusionRaw = clinicalMetricsSrc.confusion_matrix;
  const confusionMatrix =
    Array.isArray(confusionRaw) &&
    confusionRaw.every((row) => Array.isArray(row) && row.every((n) => typeof n === 'number'))
      ? (confusionRaw as number[][])
      : undefined;

  return {
    clinicalName:
      (clinicalBlock && typeof clinicalBlock.name === 'string' ? clinicalBlock.name : undefined) ??
      (typeof data.clinical_model_name === 'string' ? data.clinical_model_name : undefined),
    clinicalFeatures:
      clinicalBlock && Array.isArray(clinicalBlock.features)
        ? clinicalBlock.features.map(String)
        : clinicalBlock && Array.isArray(clinicalBlock.feature_order)
          ? clinicalBlock.feature_order.map(String)
          : Array.isArray(data.input_feature_order)
            ? data.input_feature_order.map(String)
            : undefined,
    mriName:
      (mriBlock && typeof mriBlock.name === 'string' ? mriBlock.name : undefined) ??
      (mriBlock && typeof mriBlock.architecture === 'string' ? mriBlock.architecture : undefined) ??
      (typeof data.mri_model_name === 'string' ? data.mri_model_name : undefined),
    mriClasses:
      mriBlock && Array.isArray(mriBlock.classes)
        ? mriBlock.classes.map(String)
        : mriBlock && isRecord(mriBlock.classes)
          ? Object.values(mriBlock.classes).map(String)
          : undefined,
    clinicalMetrics: {
      accuracy: pickNumber(clinicalMetricsSrc, ['accuracy', 'acc', 'clinical_accuracy']),
      rocAuc: pickNumber(clinicalMetricsSrc, ['roc_auc', 'rocAuc', 'auc']),
      precision: pickNumber(clinicalMetricsSrc, ['precision']),
      recall: pickNumber(clinicalMetricsSrc, ['recall', 'sensitivity']),
      f1: pickNumber(clinicalMetricsSrc, ['f1', 'f1_score', 'f1Score']),
      confusionMatrix,
    },
    mriMetrics: {
      dice: pickNumber(mriMetricsSrc, ['dice', 'mean_dice', 'dice_score', 'mri_dice']),
      iou: pickNumber(mriMetricsSrc, ['iou', 'mean_iou', 'jaccard', 'mri_iou']),
      rvDice: pickNumber(perClassDice, ['rv', 'RV', 'right_ventricle', '1']),
      myoDice: pickNumber(perClassDice, ['myo', 'MYO', 'myocardium', '2']),
      lvDice: pickNumber(perClassDice, ['lv', 'LV', 'left_ventricle', '3']),
      rvIou: pickNumber(perClassIou, ['rv', 'RV', 'right_ventricle', '1']),
      myoIou: pickNumber(perClassIou, ['myo', 'MYO', 'myocardium', '2']),
      lvIou: pickNumber(perClassIou, ['lv', 'LV', 'left_ventricle', '3']),
    },
    raw: data,
  };
}

export function parseClinicalPrediction(data: unknown): ClinicalPredictionResult {
  if (!isRecord(data)) {
    throw new Error('Unexpected response format from POST /api/clinical/predict.');
  }

  const predRaw =
    data.prediction ?? data.predicted_class ?? data.class ?? data.label ?? data.result;

  if (predRaw === undefined || predRaw === null) {
    throw new Error('Backend response did not include a prediction field.');
  }

  const probsArray = Array.isArray(data.probabilities)
    ? data.probabilities.map((p) => Number(p))
    : undefined;

  const prob1Raw =
    pickNumber(data, [
      'probability',
      'class_1_probability',
      'positive_probability',
      'prob_class_1',
      'risk_probability',
      'probability_class_1',
    ]) ?? (probsArray && probsArray.length >= 2 ? probsArray[1] : undefined);

  const class1Probability = normalizeProbability(prob1Raw);

  // Only expose class-0 probability when explicitly returned by the backend
  const prob0Raw =
    pickNumber(data, ['class_0_probability', 'negative_probability', 'prob_class_0']) ??
    (probsArray && probsArray.length >= 2 ? probsArray[0] : undefined);

  const class0Probability = normalizeProbability(prob0Raw);

  const label =
    typeof data.class_label === 'string'
      ? data.class_label
      : typeof data.prediction_label === 'string'
        ? data.prediction_label
        : typeof data.label === 'string'
          ? data.label
          : typeof data.interpretation === 'string'
            ? data.interpretation
            : undefined;

  return {
    prediction: typeof predRaw === 'number' || typeof predRaw === 'string' ? predRaw : String(predRaw),
    label,
    class1Probability,
    class0Probability,
    threshold: pickNumber(data, ['threshold', 'decision_threshold']),
    modelName:
      typeof data.model_name === 'string'
        ? data.model_name
        : typeof data.model === 'string'
          ? data.model
          : undefined,
    raw: data,
  };
}

export function parseMriSegmentation(data: unknown): MriSegmentationResult {
  if (!isRecord(data)) {
    throw new Error('Unexpected response format from POST /api/mri/segment.');
  }

  const slices: MriSlicePayload[] = [];

  if (Array.isArray(data.slices)) {
    data.slices.forEach((item, idx) => {
      if (!isRecord(item)) return;
      const imageUrl = normalizeImageSrc(
        item.image ?? item.image_base64 ?? item.preview ?? item.mri_image,
      );
      const overlayUrl = normalizeImageSrc(
        item.overlay ?? item.mask_image ?? item.segmentation_base64 ?? item.segmentation_overlay,
      );
      const imageMatrix = isNumberMatrix(item.image_array) ? item.image_array : null;
      const maskMatrix = isNumberMatrix(item.mask ?? item.mask_array ?? item.segmentation)
        ? ((item.mask ?? item.mask_array ?? item.segmentation) as number[][])
        : null;

      // Only add slice entries that actually supply image or mask data
      if (!imageUrl && !overlayUrl && !imageMatrix && !maskMatrix) return;

      const counts = isRecord(item.pixel_counts)
        ? {
            background: pickNumber(item.pixel_counts, ['background', '0']),
            rv: pickNumber(item.pixel_counts, ['rv', 'RV', 'right_ventricle', '1']),
            myo: pickNumber(item.pixel_counts, ['myo', 'MYO', 'myocardium', '2']),
            lv: pickNumber(item.pixel_counts, ['lv', 'LV', 'left_ventricle', '3']),
          }
        : undefined;

      slices.push({
        index: typeof item.index === 'number' ? item.index : idx,
        imageUrl,
        overlayUrl,
        imageMatrix,
        maskMatrix,
        pixelCounts: counts,
      });
    });
  } else {
    const imageUrl = normalizeImageSrc(
      data.image ??
        data.image_base64 ??
        data.preview ??
        data.mri_preview ??
        data.original_image ??
        data.original_mri_preview,
    );
    const overlayUrl = normalizeImageSrc(
      data.overlay ?? data.mask_image ?? data.segmentation_overlay ?? data.segmentation_image,
    );
    const imageMatrix = isNumberMatrix(data.image_array) ? data.image_array : null;
    const maskMatrix = isNumberMatrix(data.mask ?? data.segmentation ?? data.mask_array)
      ? ((data.mask ?? data.segmentation ?? data.mask_array) as number[][])
      : null;

    if (imageUrl || overlayUrl || imageMatrix || maskMatrix) {
      slices.push({ index: 0, imageUrl, overlayUrl, imageMatrix, maskMatrix });
    }
  }

  const metricsBlock = isRecord(data.metrics) ? data.metrics : data;

  const volumeShape = formatVolumeShape(
    data.volume_shape ??
      data.shape ??
      data.volume_dimensions ??
      data.dimensions ??
      data.input_shape ??
      data.volume_size ??
      data.segmentation_dimensions,
  );

  let numSlicesRaw =
    pickNumber(data, ['num_slices', 'slice_count', 'slices_count']) ??
    (Array.isArray(data.segmentation_dimensions) &&
     typeof data.segmentation_dimensions[0] === 'number'
       ? data.segmentation_dimensions[0]
       : undefined);
  const numSlices = numSlicesRaw !== undefined ? numSlicesRaw : slices.length > 0 ? slices.length : null;

  const confidenceRaw = pickNumber(metricsBlock, [
    'mean_max_softmax_confidence',
    'mean_max_confidence',
    'mean_confidence',
    'max_softmax_confidence',
    'avg_confidence',
    'confidence',
  ]);
  const meanMaxSoftmaxConfidence =
    confidenceRaw !== undefined
      ? normalizeProbability(confidenceRaw)
      : normalizeProbability(
          pickNumber(data, [
            'mean_max_softmax_confidence',
            'mean_max_confidence',
            'mean_confidence',
            'max_softmax_confidence',
            'avg_confidence',
            'confidence',
          ]),
        );

  return {
    filename: typeof data.filename === 'string' ? data.filename : undefined,
    volumeShape,
    numSlices,
    predictedClasses: extractPredictedClasses(data),
    meanMaxSoftmaxConfidence,
    modelMetadata: extractModelMetadata(data),
    hasVisualPreviews: slices.length > 0,
    slices,
    metrics: {
      dice: pickNumber(metricsBlock, ['dice', 'mean_dice', 'dice_score']),
      iou: pickNumber(metricsBlock, ['iou', 'mean_iou', 'jaccard']),
      rvAreaPercent: pickNumber(metricsBlock, ['rv_percent', 'rv_area_percent']),
      myoAreaPercent: pickNumber(metricsBlock, ['myo_percent', 'myo_area_percent']),
      lvAreaPercent: pickNumber(metricsBlock, ['lv_percent', 'lv_area_percent']),
    },
    raw: data,
  };
}

export function parseCombinedReport(data: unknown): CombinedReportResult {
  if (!isRecord(data)) {
    throw new Error('Unexpected response format from POST /api/combined/report.');
  }

  const clinicalRaw = data.clinical ?? data.clinical_prediction ?? data.clinical_result;
  const mriRaw = data.mri ?? data.mri_segmentation ?? data.mri_result;

  let clinical: ClinicalPredictionResult | null = null;
  let mri: MriSegmentationResult | null = null;

  if (isRecord(clinicalRaw)) {
    try {
      clinical = parseClinicalPrediction(clinicalRaw);
    } catch {
      clinical = null;
    }
  }

  if (isRecord(mriRaw)) {
    try {
      mri = parseMriSegmentation(mriRaw);
    } catch {
      mri = null;
    }
  }

  return {
    clinical,
    mri,
    note:
      typeof data.note === 'string'
        ? data.note
        : typeof data.disclaimer === 'string'
          ? data.disclaimer
          : undefined,
    generatedAt: typeof data.generated_at === 'string' ? data.generated_at : undefined,
    raw: data,
  };
}

export function formatMetricPercent(value: number | undefined | null, digits = 1): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return '—';
  const normalized = value > 1 && value <= 100 ? value : value * 100;
  return `${normalized.toFixed(digits)}%`;
}

export function formatMetricDecimal(value: number | undefined | null, digits = 3): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return '—';
  const normalized = value > 1 && value <= 100 ? value / 100 : value;
  return normalized.toFixed(digits);
}
