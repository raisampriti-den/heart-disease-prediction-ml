import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bpmToFrequency,
  buildEcgPath,
  sampleAtrialPulse,
  sampleCardiacPhase,
  sampleEcgVoltage,
  sampleVentricularPulse,
  wrapPhase,
} from './cardiacMath';

test('wrapPhase keeps values normalized within [0, 1)', () => {
  assert.equal(wrapPhase(0), 0);
  assert.ok(Math.abs(wrapPhase(1.25) - 0.25) < 1e-9);
  assert.ok(Math.abs(wrapPhase(-0.2) - 0.8) < 1e-9);
});

test('sampleEcgVoltage peaks sharply at the QRS R-wave', () => {
  const baseline = sampleEcgVoltage(0.02);
  const rPeak = sampleEcgVoltage(0.305);
  const sDip = sampleEcgVoltage(0.338);
  assert.ok(rPeak > 0.85, `Expected R-wave peak > 0.85, got ${rPeak}`);
  assert.ok(sDip < baseline, `Expected S-wave below baseline, got ${sDip}`);
});

test('ventricular and atrial pulse envelopes stay bounded in [0, 1]', () => {
  for (let i = 0; i < 40; i++) {
    const p = i / 40;
    const v = sampleVentricularPulse(p);
    const a = sampleAtrialPulse(p);
    assert.ok(v >= 0 && v <= 1);
    assert.ok(a >= 0 && a <= 1);
  }
});

test('sampleCardiacPhase assigns accurate phase labels', () => {
  assert.equal(sampleCardiacPhase(0.16).phaseLabel, 'Atrial Systole');
  assert.equal(sampleCardiacPhase(0.32).phaseLabel, 'Ventricular Systole');
  assert.equal(sampleCardiacPhase(0.54).phaseLabel, 'Isovolumetric Relaxation');
  assert.equal(sampleCardiacPhase(0.85).phaseLabel, 'Diastolic Filling');
});

test('bpmToFrequency clamps out-of-range BPM cleanly', () => {
  assert.equal(bpmToFrequency(60), 1);
  assert.ok(bpmToFrequency(10) >= 40 / 60);
  assert.ok(bpmToFrequency(400) <= 150 / 60);
});

test('buildEcgPath generates valid SVG path commands', () => {
  const path = buildEcgPath(400, 80, 2, 40, 0);
  assert.ok(path.startsWith('M0.0,'));
  assert.ok(path.includes(' L'));
});
