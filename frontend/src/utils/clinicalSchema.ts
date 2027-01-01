/**
 * All 13 Cleveland Heart Disease features expected by the existing
 * Logistic Regression model behind POST /api/clinical/predict.
 *
 * Feature order must remain exactly:
 * age, sex, cp, trestbps, chol, fbs, restecg, thalach, exang, oldpeak, slope, ca, thal
 */

export const CLINICAL_FEATURE_ORDER = [
  'age',
  'sex',
  'cp',
  'trestbps',
  'chol',
  'fbs',
  'restecg',
  'thalach',
  'exang',
  'oldpeak',
  'slope',
  'ca',
  'thal',
] as const;

export type ClinicalFeatureKey = (typeof CLINICAL_FEATURE_ORDER)[number];

export interface ClinicalFormValues {
  age: string;
  sex: string;
  cp: string;
  trestbps: string;
  chol: string;
  fbs: string;
  restecg: string;
  thalach: string;
  exang: string;
  oldpeak: string;
  slope: string;
  ca: string;
  thal: string;
}

export interface ClinicalNumericPayload {
  age: number;
  sex: number;
  cp: number;
  trestbps: number;
  chol: number;
  fbs: number;
  restecg: number;
  thalach: number;
  exang: number;
  oldpeak: number;
  slope: number;
  ca: number;
  thal: number;
}

export interface SelectOption {
  value: string;
  label: string;
}

export interface ClinicalFieldDef {
  key: ClinicalFeatureKey;
  label: string;
  group: 'Demographics & Vitals' | 'Symptoms & ECG' | 'Stress Test & Imaging';
  unit?: string;
  helper: string;
  kind: 'number' | 'select';
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  options?: SelectOption[];
}

export const CLINICAL_FIELDS: ClinicalFieldDef[] = [
  {
    key: 'age',
    label: 'Age',
    group: 'Demographics & Vitals',
    unit: 'years',
    helper: 'Numeric age in years.',
    kind: 'number',
    min: 18,
    max: 110,
    step: 1,
    placeholder: 'e.g. 54',
  },
  {
    key: 'sex',
    label: 'Sex',
    group: 'Demographics & Vitals',
    helper: 'Verified mapping: Female = 0, Male = 1.',
    kind: 'select',
    options: [
      { value: '0', label: 'Female' },
      { value: '1', label: 'Male' },
    ],
  },
  {
    key: 'cp',
    label: 'Chest Pain (cp)',
    group: 'Symptoms & ECG',
    helper: 'Verified mapping: Typical angina = 0, Atypical angina = 1, Non-anginal chest pain = 2, Asymptomatic = 3.',
    kind: 'select',
    options: [
      { value: '0', label: 'Typical angina' },
      { value: '1', label: 'Atypical angina' },
      { value: '2', label: 'Non-anginal chest pain' },
      { value: '3', label: 'Asymptomatic' },
    ],
  },
  {
    key: 'trestbps',
    label: 'Resting Blood Pressure (trestbps)',
    group: 'Demographics & Vitals',
    unit: 'mm Hg',
    helper: 'Systolic blood pressure measured at rest.',
    kind: 'number',
    min: 70,
    max: 240,
    step: 1,
    placeholder: 'e.g. 130',
  },
  {
    key: 'chol',
    label: 'Serum Cholesterol (chol)',
    group: 'Demographics & Vitals',
    unit: 'mg/dL',
    helper: 'Total serum cholesterol concentration.',
    kind: 'number',
    min: 80,
    max: 650,
    step: 1,
    placeholder: 'e.g. 240',
  },
  {
    key: 'fbs',
    label: 'Fasting Blood Sugar (fbs)',
    group: 'Demographics & Vitals',
    helper: 'Verified mapping: 120 mg/dL or below = 0, Above 120 mg/dL = 1.',
    kind: 'select',
    options: [
      { value: '0', label: '120 mg/dL or below' },
      { value: '1', label: 'Above 120 mg/dL' },
    ],
  },
  {
    key: 'restecg',
    label: 'Resting ECG (restecg)',
    group: 'Symptoms & ECG',
    helper: 'Verified mapping: Normal = 0, ST-T wave abnormality = 1, Left ventricular hypertrophy = 2.',
    kind: 'select',
    options: [
      { value: '0', label: 'Normal' },
      { value: '1', label: 'ST-T wave abnormality' },
      { value: '2', label: 'Left ventricular hypertrophy' },
    ],
  },
  {
    key: 'thalach',
    label: 'Maximum Heart Rate (thalach)',
    group: 'Symptoms & ECG',
    unit: 'bpm',
    helper: 'Maximum heart rate achieved.',
    kind: 'number',
    min: 50,
    max: 240,
    step: 1,
    placeholder: 'e.g. 152',
  },
  {
    key: 'exang',
    label: 'Exercise-Induced Angina (exang)',
    group: 'Stress Test & Imaging',
    helper: 'Verified mapping: No = 0, Yes = 1.',
    kind: 'select',
    options: [
      { value: '0', label: 'No' },
      { value: '1', label: 'Yes' },
    ],
  },
  {
    key: 'oldpeak',
    label: 'ST Depression (oldpeak)',
    group: 'Stress Test & Imaging',
    unit: 'mm',
    helper: 'Numeric ST depression value.',
    kind: 'number',
    min: 0,
    max: 8,
    step: 0.1,
    placeholder: 'e.g. 1.2',
  },
  {
    key: 'slope',
    label: 'Slope (slope)',
    group: 'Stress Test & Imaging',
    helper: 'Verified mapping: Up-sloping = 0, Flat = 1, Down-sloping = 2.',
    kind: 'select',
    options: [
      { value: '0', label: 'Up-sloping' },
      { value: '1', label: 'Flat' },
      { value: '2', label: 'Down-sloping' },
    ],
  },
  {
    key: 'ca',
    label: 'ca',
    group: 'Stress Test & Imaging',
    helper: 'Numerical value only: 0, 1, 2, or 3.',
    kind: 'select',
    options: [
      { value: '0', label: '0' },
      { value: '1', label: '1' },
      { value: '2', label: '2' },
      { value: '3', label: '3' },
    ],
  },
  {
    key: 'thal',
    label: 'thal',
    group: 'Stress Test & Imaging',
    helper: 'Numerical value only: 0, 1, or 2.',
    kind: 'select',
    options: [
      { value: '0', label: '0' },
      { value: '1', label: '1' },
      { value: '2', label: '2' },
    ],
  },
];

export const EMPTY_CLINICAL_FORM: ClinicalFormValues = {
  age: '',
  sex: '',
  cp: '',
  trestbps: '',
  chol: '',
  fbs: '',
  restecg: '',
  thalach: '',
  exang: '',
  oldpeak: '',
  slope: '',
  ca: '',
  thal: '',
};

/** Neutral reference input values strictly to populate form inputs for convenience (NOT predictions). */
export const REFERENCE_CLINICAL_INPUTS: ClinicalFormValues = {
  age: '54',
  sex: '1',
  cp: '1',
  trestbps: '132',
  chol: '236',
  fbs: '0',
  restecg: '0',
  thalach: '154',
  exang: '0',
  oldpeak: '0.8',
  slope: '0',
  ca: '0',
  thal: '1',
};

export function validateClinicalForm(
  values: ClinicalFormValues,
): Partial<Record<ClinicalFeatureKey, string>> {
  const errors: Partial<Record<ClinicalFeatureKey, string>> = {};

  for (const field of CLINICAL_FIELDS) {
    const raw = values[field.key].trim();
    if (!raw) {
      errors[field.key] = `Please enter or select ${field.label.toLowerCase()}.`;
      continue;
    }

    const num = Number(raw);
    if (!Number.isFinite(num)) {
      errors[field.key] = `${field.label} must be a valid number.`;
      continue;
    }

    if (field.kind === 'select' && field.options) {
      const allowed = new Set(field.options.map((opt) => opt.value));
      if (!allowed.has(raw)) {
        errors[field.key] = `Please choose a valid option for ${field.label}.`;
      }
      continue;
    }

    if (field.kind === 'number') {
      if (field.min !== undefined && num < field.min) {
        errors[field.key] = `Must be at least ${field.min}${field.unit ? ` ${field.unit}` : ''}.`;
      } else if (field.max !== undefined && num > field.max) {
        errors[field.key] = `Must be ${field.max}${field.unit ? ` ${field.unit}` : ''} or less.`;
      }
    }
  }

  return errors;
}

/**
 * Builds the exact 13-feature numeric payload preserving the required order:
 * age, sex, cp, trestbps, chol, fbs, restecg, thalach, exang, oldpeak, slope, ca, thal
 */
export function buildClinicalPayload(values: ClinicalFormValues): ClinicalNumericPayload {
  const parse = (k: ClinicalFeatureKey) => Number(values[k].trim());

  return {
    age: parse('age'),
    sex: parse('sex'),
    cp: parse('cp'),
    trestbps: parse('trestbps'),
    chol: parse('chol'),
    fbs: parse('fbs'),
    restecg: parse('restecg'),
    thalach: parse('thalach'),
    exang: parse('exang'),
    oldpeak: parse('oldpeak'),
    slope: parse('slope'),
    ca: parse('ca'),
    thal: parse('thal'),
  };
}

export function describeClinicalValue(key: ClinicalFeatureKey, rawValue: string): string {
  const field = CLINICAL_FIELDS.find((f) => f.key === key);
  if (!field) return rawValue;
  if (field.kind === 'select' && field.options) {
    const match = field.options.find((opt) => opt.value === rawValue);
    return match ? match.label : rawValue;
  }
  return field.unit ? `${rawValue} ${field.unit}` : rawValue;
}
