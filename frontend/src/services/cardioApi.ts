import {
  ACCEPTED_MRI_EXTENSIONS,
  type ClinicalPredictionResult,
  type CombinedReportResult,
  type HealthResponse,
  isValidHdf5FileName,
  type ModelsInfoResponse,
  type MriSegmentationResult,
  parseClinicalPrediction,
  parseCombinedReport,
  parseHealthResponse,
  parseModelsInfoResponse,
  parseMriSegmentation,
} from '../utils/apiParsers';
import type { ClinicalNumericPayload } from '../utils/clinicalSchema';

export { ACCEPTED_MRI_EXTENSIONS, isValidHdf5FileName };

const STORAGE_KEY = 'cardiovision_api_base_url';
const DEFAULT_API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL || (import.meta.env?.DEV ? 'http://127.0.0.1:8000' : '');

export function getApiBaseUrl(): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && saved.trim()) {
      return saved.trim().replace(/\/+$/, '');
    }
  } catch {
    // Ignore storage access errors
  }
  return String(DEFAULT_API_BASE_URL).trim().replace(/\/+$/, '');
}

export function setApiBaseUrl(nextUrl: string): string {
  const cleaned = nextUrl.trim().replace(/\/+$/, '') || DEFAULT_API_BASE_URL;
  try {
    window.localStorage.setItem(STORAGE_KEY, cleaned);
  } catch {
    // Ignore storage access errors
  }
  return cleaned;
}

export function resetApiBaseUrl(): string {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
  return String(DEFAULT_API_BASE_URL).trim().replace(/\/+$/, '');
}

export class CardioApiError extends Error {
  endpoint: string;
  status?: number;
  isNetworkError: boolean;

  constructor(message: string, endpoint: string, status?: number, isNetworkError = false) {
    super(message);
    this.name = 'CardioApiError';
    this.endpoint = endpoint;
    this.status = status;
    this.isNetworkError = isNetworkError;
  }
}

function extractFastApiErrorDetail(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return fallback;
  const record = body as Record<string, unknown>;
  if (typeof record.detail === 'string' && record.detail.trim()) {
    return record.detail.trim();
  }
  if (Array.isArray(record.detail) && record.detail.length > 0) {
    const msgs = record.detail
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object') {
          const entry = item as Record<string, unknown>;
          const loc = Array.isArray(entry.loc) ? entry.loc.join('.') : '';
          const msg = typeof entry.msg === 'string' ? entry.msg : '';
          return loc && msg ? `${loc}: ${msg}` : msg;
        }
        return '';
      })
      .filter(Boolean);
    if (msgs.length > 0) return msgs.join('; ');
  }
  if (typeof record.error === 'string' && record.error.trim()) {
    return record.error.trim();
  }
  if (typeof record.message === 'string' && record.message.trim()) {
    return record.message.trim();
  }
  return fallback;
}

async function requestJson(
  path: string,
  options: RequestInit = {},
  timeoutMs = 15000,
): Promise<unknown> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new CardioApiError(
      'API base URL is not configured. Set VITE_API_BASE_URL to your FastAPI backend URL.',
      path,
      undefined,
      true,
    );
  }
  const url = `${baseUrl}${path}`;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });

    if (!response.ok) {
      let detail = `Server responded with status ${response.status}.`;
      try {
        const body = await response.json();
        detail = extractFastApiErrorDetail(body, detail);
      } catch {
        // Keep status message
      }
      throw new CardioApiError(detail, url, response.status, false);
    }

    return await response.json();
  } catch (err) {
    if (err instanceof CardioApiError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new CardioApiError(
        `Request timed out after ${Math.round(timeoutMs / 1000)}s while reaching ${url}.`,
        url,
        undefined,
        true,
      );
    }
    throw new CardioApiError(
      `Unable to reach the FastAPI backend at ${baseUrl}. Confirm your server is running and CORS allows this origin.`,
      url,
      undefined,
      true,
    );
  } finally {
    window.clearTimeout(timer);
  }
}

export async function checkHealth(): Promise<HealthResponse> {
  const data = await requestJson('/health', { method: 'GET' }, 4500);
  return parseHealthResponse(data);
}

export async function fetchModelsInfo(): Promise<ModelsInfoResponse> {
  const data = await requestJson('/api/models/info', { method: 'GET' }, 6000);
  return parseModelsInfoResponse(data);
}

export async function predictClinical(
  payload: ClinicalNumericPayload,
): Promise<ClinicalPredictionResult> {
  // Enforce exact 13-feature key order in serialized JSON body
  const orderedPayload: ClinicalNumericPayload = {
    age: payload.age,
    sex: payload.sex,
    cp: payload.cp,
    trestbps: payload.trestbps,
    chol: payload.chol,
    fbs: payload.fbs,
    restecg: payload.restecg,
    thalach: payload.thalach,
    exang: payload.exang,
    oldpeak: payload.oldpeak,
    slope: payload.slope,
    ca: payload.ca,
    thal: payload.thal,
  };

  const data = await requestJson(
    '/api/clinical/predict',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orderedPayload),
    },
    15000,
  );
  return parseClinicalPrediction(data);
}

export async function segmentMri(file: File): Promise<MriSegmentationResult> {
  if (!isValidHdf5FileName(file.name)) {
    throw new CardioApiError(
      'Unsupported file format. Only .h5 and .hdf5 files containing a 3D MRI volume with dataset "image" are accepted.',
      '/api/mri/segment',
      400,
      false,
    );
  }

  const formData = new FormData();
  formData.append('file', file);

  const data = await requestJson(
    '/api/mri/segment',
    {
      method: 'POST',
      body: formData,
    },
    60000,
  );
  return parseMriSegmentation(data);
}

export async function generateCombinedReport(params: {
  clinical?: ClinicalNumericPayload;
  mriFile?: File;
}): Promise<CombinedReportResult> {
  if (params.mriFile && !isValidHdf5FileName(params.mriFile.name)) {
    throw new CardioApiError(
      'Unsupported MRI file format. Only .h5 and .hdf5 files containing a 3D MRI volume with dataset "image" are accepted.',
      '/api/combined/report',
      400,
      false,
    );
  }

  const formData = new FormData();
  if (params.clinical) {
    const orderedPayload: ClinicalNumericPayload = {
      age: params.clinical.age,
      sex: params.clinical.sex,
      cp: params.clinical.cp,
      trestbps: params.clinical.trestbps,
      chol: params.clinical.chol,
      fbs: params.clinical.fbs,
      restecg: params.clinical.restecg,
      thalach: params.clinical.thalach,
      exang: params.clinical.exang,
      oldpeak: params.clinical.oldpeak,
      slope: params.clinical.slope,
      ca: params.clinical.ca,
      thal: params.clinical.thal,
    };
    formData.append('clinical', JSON.stringify(orderedPayload));
  }
  if (params.mriFile) {
    formData.append('file', params.mriFile);
  }

  const data = await requestJson(
    '/api/combined/report',
    {
      method: 'POST',
      body: formData,
    },
    60000,
  );
  return parseCombinedReport(data);
}
