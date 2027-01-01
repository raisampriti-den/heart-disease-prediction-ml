import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClinicalPayload,
  CLINICAL_FEATURE_ORDER,
  CLINICAL_FIELDS,
  describeClinicalValue,
  EMPTY_CLINICAL_FORM,
  REFERENCE_CLINICAL_INPUTS,
  validateClinicalForm,
} from './clinicalSchema';

test('defines exactly 13 Cleveland Heart Disease features in required order', () => {
  const expectedOrder = [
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
  ];
  assert.deepEqual([...CLINICAL_FEATURE_ORDER], expectedOrder);
  assert.equal(CLINICAL_FIELDS.length, 13);
  assert.deepEqual(
    CLINICAL_FIELDS.map((f) => f.key),
    expectedOrder,
  );
});

test('verified categorical mappings match backend contract exactly', () => {
  const optionsFor = (key: string) =>
    CLINICAL_FIELDS.find((f) => f.key === key)?.options ?? [];

  assert.deepEqual(optionsFor('sex'), [
    { value: '0', label: 'Female' },
    { value: '1', label: 'Male' },
  ]);
  assert.deepEqual(optionsFor('cp'), [
    { value: '0', label: 'Typical angina' },
    { value: '1', label: 'Atypical angina' },
    { value: '2', label: 'Non-anginal chest pain' },
    { value: '3', label: 'Asymptomatic' },
  ]);
  assert.deepEqual(optionsFor('fbs'), [
    { value: '0', label: '120 mg/dL or below' },
    { value: '1', label: 'Above 120 mg/dL' },
  ]);
  assert.deepEqual(optionsFor('restecg'), [
    { value: '0', label: 'Normal' },
    { value: '1', label: 'ST-T wave abnormality' },
    { value: '2', label: 'Left ventricular hypertrophy' },
  ]);
  assert.deepEqual(optionsFor('exang'), [
    { value: '0', label: 'No' },
    { value: '1', label: 'Yes' },
  ]);
  assert.deepEqual(optionsFor('slope'), [
    { value: '0', label: 'Up-sloping' },
    { value: '1', label: 'Flat' },
    { value: '2', label: 'Down-sloping' },
  ]);
  assert.deepEqual(optionsFor('ca'), [
    { value: '0', label: '0' },
    { value: '1', label: '1' },
    { value: '2', label: '2' },
    { value: '3', label: '3' },
  ]);
  assert.deepEqual(optionsFor('thal'), [
    { value: '0', label: '0' },
    { value: '1', label: '1' },
    { value: '2', label: '2' },
  ]);
});

test('validation rejects empty form, invalid thal/ca codes, and out-of-range vitals', () => {
  const emptyErrors = validateClinicalForm(EMPTY_CLINICAL_FORM);
  assert.equal(Object.keys(emptyErrors).length, 13);

  const validErrors = validateClinicalForm(REFERENCE_CLINICAL_INPUTS);
  assert.equal(Object.keys(validErrors).length, 0);

  const bad = {
    ...REFERENCE_CLINICAL_INPUTS,
    age: '12',
    trestbps: '350',
    ca: '4',
    thal: '3',
  };
  const errors = validateClinicalForm(bad);
  assert.ok(errors.age);
  assert.ok(errors.trestbps);
  assert.ok(errors.ca);
  assert.ok(errors.thal);
});

test('buildClinicalPayload emits exact 13-feature order with numeric values', () => {
  const payload = buildClinicalPayload({ ...REFERENCE_CLINICAL_INPUTS, thal: '2', ca: '3' });
  assert.deepEqual(Object.keys(payload), [...CLINICAL_FEATURE_ORDER]);
  assert.equal(payload.thal, 2);
  assert.equal(payload.ca, 3);
  assert.equal(typeof payload.age, 'number');
  assert.equal(typeof payload.oldpeak, 'number');
});

test('describeClinicalValue returns verified labels and raw numbers for ca/thal', () => {
  assert.equal(describeClinicalValue('cp', '2'), 'Non-anginal chest pain');
  assert.equal(describeClinicalValue('sex', '0'), 'Female');
  assert.equal(describeClinicalValue('fbs', '1'), 'Above 120 mg/dL');
  assert.equal(describeClinicalValue('restecg', '2'), 'Left ventricular hypertrophy');
  assert.equal(describeClinicalValue('slope', '0'), 'Up-sloping');
  assert.equal(describeClinicalValue('ca', '2'), '2');
  assert.equal(describeClinicalValue('thal', '1'), '1');
  assert.equal(describeClinicalValue('trestbps', '128'), '128 mm Hg');
});
