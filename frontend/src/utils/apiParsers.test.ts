import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MriAnalysisPage } from '../pages/MriAnalysisPage';
import {
  formatMetricDecimal,
  formatMetricPercent,
  isValidHdf5FileName,
  MRI_SEGMENTATION_CLASSES,
  parseClinicalPrediction,
  parseCombinedReport,
  parseHealthResponse,
  parseModelsInfoResponse,
  parseMriSegmentation,
} from './apiParsers';

test('isValidHdf5FileName accepts only .h5 and .hdf5 extensions', () => {
  assert.equal(isValidHdf5FileName('patient001.h5'), true);
  assert.equal(isValidHdf5FileName('STUDY_02.HDF5'), true);
  assert.equal(isValidHdf5FileName('volume.nii'), false);
  assert.equal(isValidHdf5FileName('volume.nii.gz'), false);
  assert.equal(isValidHdf5FileName('volume.npz'), false);
  assert.equal(isValidHdf5FileName('slice.png'), false);
  assert.equal(isValidHdf5FileName('slice.jpg'), false);
});

test('MRI_SEGMENTATION_CLASSES uses exact verified names', () => {
  assert.deepEqual(MRI_SEGMENTATION_CLASSES, [
    { id: 0, name: 'Background' },
    { id: 1, name: 'Right ventricle cavity' },
    { id: 2, name: 'Myocardium' },
    { id: 3, name: 'Left ventricle cavity' },
  ]);
});

test('parseHealthResponse handles standard FastAPI payload', () => {
  const res = parseHealthResponse({ status: 'ok', service: 'cardiovision', models_loaded: { clinical: true } });
  assert.equal(res.status, 'ok');
  assert.equal(res.modelsLoaded?.clinical, true);
});

test('parseModelsInfoResponse extracts clinical and MRI metrics accurately', () => {
  const parsed = parseModelsInfoResponse({
    clinical: { name: 'LogReg', accuracy: 0.87, roc_auc: 0.92, precision: 0.85, recall: 0.88, f1: 0.86 },
    mri: { name: 'UNet', dice: 0.91, iou: 0.84, per_class_dice: { rv: 0.89, myo: 0.88, lv: 0.95 } },
  });
  assert.equal(parsed.clinicalMetrics.accuracy, 0.87);
  assert.equal(parsed.clinicalMetrics.rocAuc, 0.92);
  assert.equal(parsed.mriMetrics.dice, 0.91);
  assert.equal(parsed.mriMetrics.lvDice, 0.95);
});

test('parseClinicalPrediction handles probabilities array, leaves class0 null if omitted, and throws when prediction missing', () => {
  const withBoth = parseClinicalPrediction({ prediction: 1, probabilities: [0.22, 0.78] });
  assert.equal(withBoth.prediction, 1);
  assert.equal(withBoth.class1Probability, 0.78);
  assert.equal(withBoth.class0Probability, 0.22);

  const class1Only = parseClinicalPrediction({ prediction: 1, class_1_probability: 0.64 });
  assert.equal(class1Only.class1Probability, 0.64);
  assert.equal(class1Only.class0Probability, null);

  assert.throws(() => parseClinicalPrediction({ foo: 'bar' }));
});

test('parseMriSegmentation handles summary-only responses honestly without fabricating previews', () => {
  const summaryOnly = parseMriSegmentation({
    filename: 'patient001.h5',
    volume_shape: [10, 256, 256],
    predicted_classes: [0, 1, 2, 3],
    mean_max_softmax_confidence: 0.942,
    model_name: 'acdc-unet',
    class_counts: { 0: 500000, 1: 4200, 2: 6100, 3: 5300 },
  });
  assert.equal(summaryOnly.hasVisualPreviews, false);
  assert.equal(summaryOnly.slices.length, 0);
  assert.equal(summaryOnly.volumeShape, '10 × 256 × 256');
  assert.equal(summaryOnly.meanMaxSoftmaxConfidence, 0.942);
  assert.equal(summaryOnly.predictedClasses.length, 4);
  assert.equal(summaryOnly.predictedClasses[1].name, 'Right ventricle cavity');
  assert.equal(summaryOnly.predictedClasses[1].voxelCount, 4200);
  assert.equal(summaryOnly.modelMetadata[0].key, 'model_name');
  assert.equal(summaryOnly.modelMetadata[0].value, 'acdc-unet');

  const withPreviews = parseMriSegmentation({
    filename: 'patient002.h5',
    slices: [{ index: 0, image: 'abc123', overlay: 'def456' }],
    metrics: { dice: 0.9, iou: 0.82 },
  });
  assert.equal(withPreviews.hasVisualPreviews, true);
  assert.equal(withPreviews.slices.length, 1);
  assert.equal(withPreviews.slices[0].imageUrl, 'data:image/png;base64,abc123');
  assert.equal(withPreviews.metrics.dice, 0.9);
});

test('parseCombinedReport keeps clinical and mri strictly separated', () => {
  const combined = parseCombinedReport({
    clinical: { prediction: 0, probability: 0.19 },
    mri: { filename: 'scan.h5', slices: [], volume_shape: [8, 128, 128] },
    note: 'Independent model outputs.',
  });
  assert.equal(combined.clinical?.prediction, 0);
  assert.equal(combined.clinical?.class0Probability, null);
  assert.equal(combined.mri?.filename, 'scan.h5');
  assert.equal(combined.mri?.hasVisualPreviews, false);
  assert.equal(combined.mri?.volumeShape, '8 × 128 × 128');
  assert.equal(combined.note, 'Independent model outputs.');
});

test('parseMriSegmentation keeps every returned slice preview with its index', () => {
  const slices = Array.from({ length: 9 }, (_, index) => ({
    index,
    image: `img${index}`,
    overlay: `ov${index}`,
  }));
  const parsed = parseMriSegmentation({ slices, segmentation_dimensions: [9, 256, 256] });
  assert.equal(parsed.hasVisualPreviews, true);
  assert.equal(parsed.slices.length, 9);
  assert.equal(parsed.slices[8].index, 8);
  assert.equal(parsed.slices[8].imageUrl, 'data:image/png;base64,img8');
  assert.equal(parsed.slices[8].overlayUrl, 'data:image/png;base64,ov8');
  assert.equal(parsed.numSlices, 9);
});

test('MriAnalysisPage renders all nine matching original and overlay thumbnails', () => {
  const mriResult = parseMriSegmentation({
    slices: Array.from({ length: 9 }, (_, index) => ({
      index,
      image: `data:image/png;base64,original-${index}`,
      overlay: `data:image/png;base64,overlay-${index}`,
    })),
    segmentation_dimensions: [9, 256, 256],
  });
  const markup = renderToStaticMarkup(
    createElement(MriAnalysisPage, {
      health: null,
      checkingHealth: false,
      healthError: null,
      onRefreshHealth: () => {},
      mriFile: null,
      onMriFileChange: () => {},
      mriResult,
      onMriResultChange: () => {},
      onNavigate: () => {},
    }),
  );
  const thumbnails = markup
    .split('</button>')
    .filter((part) => part.includes('aria-label="Select MRI slice '));

  assert.equal(thumbnails.length, 9);
  thumbnails.forEach((thumbnail, index) => {
    assert.match(thumbnail, new RegExp(`Slice ${index + 1}/9`));
    assert.match(thumbnail, new RegExp(`src="data:image/png;base64,original-${index}"`));
    assert.match(thumbnail, new RegExp(`src="data:image/png;base64,overlay-${index}"`));
  });
});

test('metric formatters render em-dash for missing values', () => {
  assert.equal(formatMetricPercent(undefined), '—');
  assert.equal(formatMetricPercent(0.875), '87.5%');
  assert.equal(formatMetricDecimal(undefined), '—');
  assert.equal(formatMetricDecimal(0.9123), '0.912');
});
