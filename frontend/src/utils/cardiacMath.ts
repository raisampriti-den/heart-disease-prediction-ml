/**
 * Pure physiological timing helpers for syncing the 3D beating heart,
 * pulsing rings, and real-time P-Q-R-S-T ECG waveform.
 */

export interface CardiacPhaseState {
  /** Normalized phase within one cardiac cycle in [0, 1). */
  phase: number;
  /** Normalized ECG voltage roughly in [-0.35, 1.0]. */
  ecgVoltage: number;
  /** Ventricular volumetric pulse envelope in [0, 1]. */
  ventricularPulse: number;
  /** Atrial contraction envelope in [0, 1]. */
  atrialPulse: number;
  /** Human-readable cardiac cycle phase label. */
  phaseLabel: 'Atrial Systole' | 'Ventricular Systole' | 'Isovolumetric Relaxation' | 'Diastolic Filling';
}

function gaussian(x: number, center: number, width: number, amplitude: number): number {
  const d = (x - center) / width;
  return amplitude * Math.exp(-0.5 * d * d);
}

/**
 * Normalize an arbitrary time-based phase value into [0, 1).
 */
export function wrapPhase(value: number): number {
  const mod = value % 1;
  return mod < 0 ? mod + 1 : mod;
}

/**
 * Sample an idealized Lead II P-Q-R-S-T ECG voltage at phase p in [0, 1).
 */
export function sampleEcgVoltage(rawPhase: number): number {
  const p = wrapPhase(rawPhase);
  const pWave = gaussian(p, 0.16, 0.026, 0.18);
  const qWave = gaussian(p, 0.275, 0.009, -0.16);
  const rWave = gaussian(p, 0.305, 0.011, 1.0);
  const sWave = gaussian(p, 0.338, 0.011, -0.28);
  const tWave = gaussian(p, 0.56, 0.048, 0.29);
  const uWave = gaussian(p, 0.72, 0.032, 0.035);
  return pWave + qWave + rWave + sWave + tWave + uWave;
}

/**
 * Sample ventricular lub-dub mechanical expansion envelope in [0, 1].
 */
export function sampleVentricularPulse(rawPhase: number): number {
  const p = wrapPhase(rawPhase);
  const primaryLub = gaussian(p, 0.335, 0.042, 1.0);
  const secondaryDub = gaussian(p, 0.455, 0.036, 0.48);
  const value = Math.max(0, primaryLub + secondaryDub * 0.85);
  return Math.min(1, value);
}

/**
 * Sample atrial contraction envelope in [0, 1] preceding ventricular systole.
 */
export function sampleAtrialPulse(rawPhase: number): number {
  const p = wrapPhase(rawPhase);
  return Math.min(1, Math.max(0, gaussian(p, 0.18, 0.036, 0.85)));
}

/**
 * Compute full synchronized cardiac phase snapshot.
 */
export function sampleCardiacPhase(rawPhase: number): CardiacPhaseState {
  const phase = wrapPhase(rawPhase);
  const ecgVoltage = sampleEcgVoltage(phase);
  const ventricularPulse = sampleVentricularPulse(phase);
  const atrialPulse = sampleAtrialPulse(phase);

  let phaseLabel: CardiacPhaseState['phaseLabel'] = 'Diastolic Filling';
  if (phase >= 0.1 && phase < 0.25) {
    phaseLabel = 'Atrial Systole';
  } else if (phase >= 0.25 && phase < 0.48) {
    phaseLabel = 'Ventricular Systole';
  } else if (phase >= 0.48 && phase < 0.64) {
    phaseLabel = 'Isovolumetric Relaxation';
  }

  return {
    phase,
    ecgVoltage,
    ventricularPulse,
    atrialPulse,
    phaseLabel,
  };
}

/**
 * Convert BPM to cycles per second. Clamped to physiologically sensible visual range.
 */
export function bpmToFrequency(bpm: number): number {
  const safe = Number.isFinite(bpm) ? Math.min(150, Math.max(40, bpm)) : 68;
  return safe / 60;
}

/**
 * Build an SVG path string across `cycles` beats for static/fallback or animated ECG rendering.
 */
export function buildEcgPath(
  width: number,
  height: number,
  cycles = 2.4,
  samples = 180,
  phaseOffset = 0,
): string {
  const baselineY = height * 0.64;
  const ampY = height * 0.48;
  const points: string[] = [];

  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const x = t * width;
    const v = sampleEcgVoltage(t * cycles + phaseOffset);
    const y = baselineY - v * ampY;
    points.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
  }

  return points.join(' ');
}
